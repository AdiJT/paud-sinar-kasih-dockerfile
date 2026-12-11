// Exercise the production Node build with an in-memory simulation of D1 REST.
// No credentials, remote database, email, or persistent test data are used.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

if (process.env.COOLIFY_D1_MOCK === 'true') {
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('migrations/', root)).filter((file) => file.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(`migrations/${file}`, root), 'utf8'));
  }
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(url).hostname, 'api.cloudflare.com', 'Unexpected external request');
    const body = JSON.parse(options.body);
    const queries = Array.isArray(body) ? body : [body];
    sqlite.exec('BEGIN');
    try {
      const result = queries.map(({ sql, params = [] }) => {
        const statement = sqlite.prepare(sql);
        const results = statement.all(...params.map((value) => Array.isArray(value) ? new Uint8Array(value) : value));
        const meta = sqlite.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get();
        return { success: true, results: results.map((row) => Object.fromEntries(
          Object.entries(row).map(([key, value]) => [key, ArrayBuffer.isView(value) ? Array.from(value) : value]),
        )), meta };
      });
      sqlite.exec('COMMIT');
      return Response.json({ success: true, result });
    } catch {
      sqlite.exec('ROLLBACK');
      return Response.json({ success: false });
    }
  };
} else {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));

  const child = spawn(process.execPath, ['--import', import.meta.url, 'scripts/start-node.mjs'], {
    cwd: fileURLToPath(root),
    env: {
      ...process.env,
      COOLIFY_D1_MOCK: 'true', HOST: '127.0.0.1', PORT: String(port), NODE_ENV: 'production',
      CLOUDFLARE_ACCOUNT_ID: 'test-account', CLOUDFLARE_D1_DATABASE_ID: 'test-database',
      CLOUDFLARE_API_TOKEN: 'test-token', ADMIN_RAHASIA: 'test-admin-secret-with-24-characters',
      SESI_KUNCI: 'test-session-secret-with-at-least-32-characters',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (data) => { logs += data; });
  child.stderr.on('data', (data) => { logs += data; });
  const origin = process.env.SITE_URL || 'https://sekolah.example.com';
  const headers = {
    'X-Forwarded-Host': new URL(origin).host,
    'X-Forwarded-Proto': new URL(origin).protocol.slice(0, -1),
    'X-Forwarded-For': '192.0.2.10',
  };
  const request = (path, options = {}) => fetch(`http://127.0.0.1:${port}${path}`, {
    ...options, redirect: 'manual', headers: { ...headers, ...options.headers },
    signal: AbortSignal.timeout(5_000),
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(`Node server exited: ${logs}`);
      try {
        const response = await request('/');
        ready = response.status === 200;
        await response.text();
        if (ready) break;
      } catch { /* Wait for the server to bind. */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, `Node server did not become ready: ${logs}`);

    const home = await request('/');
    assert.equal(home.status, 200);
    assert.match(await home.text(), /PAUD Sinar Kasih/);
    assert.match(home.headers.get('x-robots-tag'), /noindex/);
    const favicon = await request('/favicon.svg');
    assert.equal(favicon.status, 200);
    assert.match(favicon.headers.get('x-robots-tag'), /noindex/);
    assert.equal((await request('/admin')).status, 302);

    const login = await request('/api/admin/masuk', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ username: 'superadmin', password: 'superadmin123' }),
    });
    assert.equal(login.status, 200, await login.clone().text());
    const session = await login.json();
    assert.equal(session.ok, true);
    const cookieHeader = login.headers.get('set-cookie');
    assert.match(cookieHeader, /Secure/i, 'HTTPS proxy must produce a Secure session cookie');
    const auth = { Cookie: cookieHeader.split(';')[0], 'X-CSRF-Token': session.csrfToken, Origin: origin };
    assert.equal((await request('/admin/pengguna', { headers: auth })).status, 200);

    const patch = (originValue) => request('/api/admin/konten', {
      method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json', Origin: originValue },
      body: JSON.stringify({ id: 'visiMisi', tampilkan: true }),
    });
    assert.equal((await patch('https://attacker.example')).status, 403);
    assert.equal((await patch(origin)).status, 200, 'Same-origin writes must work through the proxy');

    const bytes = new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80, 0, 0]);
    const base64 = Buffer.from(bytes).toString('base64');
    const upload = await request('/api/admin/media', {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ besarBase64: base64, kecilBase64: base64 }),
    });
    assert.equal(upload.status, 200, await upload.clone().text());
    const media = await upload.json();
    const image = await request(`/media/${media.id}`);
    assert.equal(image.status, 200);
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), bytes);
    console.log('Coolify smoke checks passed: SSR, static assets, HTTPS proxy, login, sessions, CSRF, content mutation, and media BLOB round-trip.');
  } catch (error) {
    console.error(logs);
    throw error;
  } finally {
    const exited = once(child, 'exit');
    child.kill();
    if (child.exitCode === null) await exited;
  }
}
