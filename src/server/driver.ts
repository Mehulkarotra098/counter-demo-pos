import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';

/**
 * How the server talks to Postgres.
 *
 * - Production and `npm run test:pg`: Neon, through node-postgres (`pg`) and the pooled connection string in
 *   DATABASE_URL. Interactive transactions need a real connection, so the one-shot HTTP driver is not used.
 * - Local runs without DATABASE_URL: PGlite, a real Postgres compiled to WebAssembly, stored in `.data/pglite`.
 *   It has a single connection, so every use is queued behind one lock.
 */
export interface SqlClient {
  query<R = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: R[] }>;
}
export interface Driver extends SqlClient {
  readonly kind: 'neon' | 'pglite';
  /** A dedicated connection for one transaction. */
  withClient<R>(fn: (c: SqlClient) => Promise<R>): Promise<R>;
}

function neonDriver(url: string): Driver {
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  // Fluid Compute: release idle connections before the instance is suspended.
  attachDatabasePool(pool);
  pool.on('error', () => { /* a dropped idle connection is replaced on next use */ });
  return {
    kind: 'neon',
    query: async (text, params) => pool.query(text, params as unknown[]) as never,
    async withClient(fn) {
      const c = await pool.connect();
      try {
        return await fn({ query: async (text, params) => c.query(text, params as unknown[]) as never });
      } finally {
        c.release();
      }
    },
  };
}

function pgliteDriver(dir: string): Driver {
  let ready: Promise<{ query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }> | null = null;
  const open = () => (ready ??= import('@electric-sql/pglite').then(async ({ PGlite }) => {
    const db = new PGlite(dir);
    await db.waitReady;
    return { query: (t: string, p?: unknown[]) => db.query(t, p as unknown[]) };
  }));
  let lock: Promise<void> = Promise.resolve();
  const exclusive = <R>(fn: () => Promise<R>): Promise<R> => {
    const r = lock.then(fn, fn);
    lock = r.then(() => undefined, () => undefined);
    return r;
  };
  return {
    kind: 'pglite',
    query: (text, params) => exclusive(async () => (await open()).query(text, params)) as never,
    withClient: (fn) => exclusive(async () => {
      const db = await open();
      return fn({ query: async (text, params) => db.query(text, params) as never });
    }),
  };
}

const g = globalThis as unknown as { __counterDriver?: Driver };
export function driver(): Driver {
  if (g.__counterDriver) return g.__counterDriver;
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (url) g.__counterDriver = neonDriver(url);
  else if (process.env.VERCEL) throw new Error('DATABASE_URL is not set: connect the Neon database to this Vercel project.');
  else g.__counterDriver = pgliteDriver(process.env.COUNTER_PGLITE_DIR ?? '.data/pglite');
  return g.__counterDriver;
}
/** Tests point the server at a specific database. */
export function useDriver(d: Driver) {
  g.__counterDriver = d;
}
export function createNeonDriver(url: string) {
  return neonDriver(url);
}
