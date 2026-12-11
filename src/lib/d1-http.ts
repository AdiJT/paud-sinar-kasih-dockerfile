// Subset of the D1 binding used by this application, backed by the REST API.
// Keep batches in one request so D1 preserves their transaction semantics.
type Query = { sql: string; params: unknown[] };
type QueryResult<T = Record<string, unknown>> = {
  success: boolean;
  results: T[];
  meta: { changes?: number; last_row_id?: number; [key: string]: unknown };
};

function serializeParameter(value: unknown): unknown {
  if (value === null || typeof value === 'string') return value;
  if (typeof value === 'boolean') return Number(value);
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof ArrayBuffer) return Array.from(new Uint8Array(value));
  if (ArrayBuffer.isView(value)) {
    return Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
  }
  throw new TypeError('D1_TYPE_ERROR: unsupported parameter type');
}

export class D1HttpDatabase {
  private endpoint: string;
  private apiToken: string;
  private fetcher: typeof fetch;

  constructor(
    config: { accountId?: string; databaseId?: string; apiToken?: string },
    fetcher: typeof fetch = fetch,
  ) {
    const { accountId, databaseId, apiToken } = config;
    if (!accountId || !databaseId || !apiToken) {
      throw new Error('Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, and CLOUDFLARE_API_TOKEN in the runtime environment.');
    }
    this.endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`;
    this.apiToken = apiToken;
    this.fetcher = fetcher;
  }

  prepare(sql: string): D1HttpStatement {
    return new D1HttpStatement(this, { sql, params: [] });
  }

  async batch<T = Record<string, unknown>>(statements: D1HttpStatement[]): Promise<QueryResult<T>[]> {
    if (statements.length === 0) return [];
    if (statements.some((statement) => statement.database !== this)) {
      throw new TypeError('D1_BATCH_ERROR: statements must use the same database');
    }
    return this.query<T>(statements.map((statement) => statement.query));
  }

  async query<T = Record<string, unknown>>(queries: Query[]): Promise<QueryResult<T>[]> {
    let response: Response;
    try {
      response = await this.fetcher(this.endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(queries.length === 1 ? queries[0] : queries),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new Error('D1_HTTP_UNAVAILABLE');
    }
    if (!response.ok) throw new Error(`D1_HTTP_ERROR: HTTP ${response.status}`);

    let payload: { success?: boolean; result?: QueryResult<T>[] };
    try {
      payload = await response.json();
    } catch {
      throw new Error('D1_HTTP_ERROR: invalid response');
    }
    if (!payload?.success || !Array.isArray(payload.result) || payload.result.length !== queries.length ||
      payload.result.some((result) => !result?.success || !Array.isArray(result.results))) {
      // Do not propagate Cloudflare messages: they can include SQL or personal data.
      throw new Error('D1_QUERY_ERROR');
    }
    return payload.result;
  }
}

class D1HttpStatement {
  readonly database: D1HttpDatabase;
  readonly query: Query;

  constructor(database: D1HttpDatabase, query: Query) {
    this.database = database;
    this.query = query;
  }

  bind(...values: unknown[]): D1HttpStatement {
    return new D1HttpStatement(this.database, { sql: this.query.sql, params: values.map(serializeParameter) });
  }

  async all<T = Record<string, unknown>>(): Promise<QueryResult<T>> {
    const [result] = await this.database.query<T>([this.query]);
    return result;
  }

  async run<T = Record<string, unknown>>(): Promise<QueryResult<T>> {
    return this.all<T>();
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | unknown | null> {
    const { results } = await this.all<T>();
    const row = results[0];
    if (!row) return null;
    if (column === undefined) return row;
    if (!Object.hasOwn(row as object, column)) throw new Error('D1_COLUMN_NOTFOUND');
    return (row as Record<string, unknown>)[column];
  }
}
