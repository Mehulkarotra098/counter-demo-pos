import { AsyncLocalStorage } from 'node:async_hooks';
import { createMemoryDb } from '../db/memory';
import type { CounterDb } from '../db/db';

/**
 * A fresh, empty database for each test.
 * - `npm test`: in memory, with serialised, nesting, roll-back-on-error transactions (the same rules as Postgres).
 * - `npm run test:pg`: real Postgres through the server's own adapter. Neon when TEST_DATABASE_URL is set (its
 *   tables are emptied before every test, so use a disposable database or branch), otherwise PGlite in memory.
 */
export async function freshDb(): Promise<CounterDb> {
  if (process.env.COUNTER_TEST_PG === '1') {
    const { freshPgDb } = await import('./pg');
    return freshPgDb();
  }
  return createMemoryDb(new AsyncLocalStorage());
}
