import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D1HttpDatabase } from '../src/lib/d1-http.ts';

const config = { accountId: 'test-account', databaseId: 'test-database', apiToken: 'test-token' };
const ok = (results = [], meta = {}) => ({ success: true, results, meta });
const response = (result) => Response.json({ success: true, result });

test('prepared statements preserve parameters without inserting them into SQL', async () => {
  const db = new D1HttpDatabase(config, async (url, options) => {
    assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/test-account/d1/database/test-database/query');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { sql: 'SELECT ? AS nama', params: ["O'Brien"] });
    return response([ok([{ nama: "O'Brien" }])]);
  });
  assert.deepEqual(await db.prepare('SELECT ? AS nama').bind("O'Brien").first(), { nama: "O'Brien" });
});

test('first returns null for no rows and supports named columns', async () => {
  const db = new D1HttpDatabase(config, async () => response([ok([{ total: 7 }])]));
  assert.equal(await db.prepare('SELECT COUNT(*) AS total FROM konten').first('total'), 7);
  await assert.rejects(db.prepare('SELECT 7 AS total').first('missing'), /D1_COLUMN_NOTFOUND/);
  const empty = new D1HttpDatabase(config, async () => response([ok()]));
  assert.equal(await empty.prepare('SELECT * FROM konten').first(), null);
});

test('run preserves metadata used for audit counts and newly created accounts', async () => {
  const db = new D1HttpDatabase(config, async () => response([ok([], { changes: 1, last_row_id: 12 })]));
  const result = await db.prepare('INSERT INTO akun_admin DEFAULT VALUES').run();
  assert.equal(result.meta.changes, 1);
  assert.equal(result.meta.last_row_id, 12);
});

test('media batches keep both variants in one REST transaction and serialize BLOBs', async () => {
  let calls = 0;
  const db = new D1HttpDatabase(config, async (_, options) => {
    calls++;
    assert.deepEqual(JSON.parse(options.body), [
      { sql: 'INSERT INTO media VALUES (?, ?)', params: ['besar', [1, 2]] },
      { sql: 'INSERT INTO media VALUES (?, ?)', params: ['kecil', [3, 4]] },
    ]);
    return response([ok([], { changes: 1 }), ok([], { changes: 1 })]);
  });
  const statement = db.prepare('INSERT INTO media VALUES (?, ?)');
  const bytes = new Uint8Array([0, 1, 2, 9]);
  const results = await db.batch([
    statement.bind('besar', bytes.subarray(1, 3)),
    statement.bind('kecil', new Uint8Array([3, 4]).buffer),
  ]);
  assert.equal(calls, 1);
  assert.equal(results.length, 2);
  assert.deepEqual(statement.query.params, []);
});

test('unsupported parameters fail before making a network request', () => {
  const db = new D1HttpDatabase(config, async () => assert.fail('Unexpected request'));
  for (const value of [undefined, NaN, Infinity, {}, 1n]) {
    assert.throws(() => db.prepare('SELECT ?').bind(value), /D1_TYPE_ERROR/);
  }
  assert.deepEqual(db.prepare('SELECT ?, ?').bind(true, null).query.params, [1, null]);
});

test('batches cannot mix database connections; empty batches do not make requests', async () => {
  const db = new D1HttpDatabase(config, async () => assert.fail('Unexpected request'));
  const other = new D1HttpDatabase(config);
  await assert.rejects(db.batch([other.prepare('SELECT 1')]), /D1_BATCH_ERROR/);
  assert.deepEqual(await db.batch([]), []);
});

test('Cloudflare HTTP errors do not leak the response body or credentials', async () => {
  const db = new D1HttpDatabase(config, async () => new Response('private SQL and token', { status: 403 }));
  await assert.rejects(db.prepare('SELECT 1').all(), { message: 'D1_HTTP_ERROR: HTTP 403' });
});

test('failed SQL statements and malformed responses are rejected', async () => {
  for (const payload of [
    null,
    { success: false, errors: [{ message: 'private SQL' }] },
    { success: true, result: [{ success: false, error: 'private SQL' }] },
    { success: true, result: [null] },
    { success: true, result: [] },
    { success: true, result: [{ success: true }] },
  ]) {
    const db = new D1HttpDatabase(config, async () => Response.json(payload));
    await assert.rejects(db.prepare('SELECT 1').all(), { message: 'D1_QUERY_ERROR' });
  }
  const invalid = new D1HttpDatabase(config, async () => new Response('invalid JSON'));
  await assert.rejects(invalid.prepare('SELECT 1').all(), { message: 'D1_HTTP_ERROR: invalid response' });
});

test('network errors are redacted and writes are never retried automatically', async () => {
  let calls = 0;
  const db = new D1HttpDatabase(config, async (_, options) => {
    calls++;
    assert.ok(options.signal instanceof AbortSignal);
    throw new Error('private network details');
  });
  await assert.rejects(db.prepare('INSERT INTO konten DEFAULT VALUES').run(), { message: 'D1_HTTP_UNAVAILABLE' });
  assert.equal(calls, 1);
});

test('missing runtime credentials fail with an actionable configuration error', () => {
  assert.throws(() => new D1HttpDatabase({}), /CLOUDFLARE_ACCOUNT_ID/);
});
