import { LEDGER_TABLES, type CounterDb } from '../db/db';
import { DEFAULT_OUTLET, OUTLETS, type Outlet } from '../domain/outlets';
import { createNeonDriver, useDriver, type Driver } from '../server/driver';
import { pgDb } from '../server/pgdb';
import { migrate } from '../server/schema';

let driver: Driver | null = null;
let migrated = false;

async function pglite(): Promise<Driver> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.waitReady;
  let lock: Promise<void> = Promise.resolve();
  const exclusive = <R>(fn: () => Promise<R>): Promise<R> => { const r = lock.then(fn, fn); lock = r.then(() => undefined, () => undefined); return r; };
  return {
    kind: 'pglite',
    query: (t, p) => exclusive(() => db.query(t, p as unknown[])) as never,
    withClient: (fn) => exclusive(() => fn({ query: (t, p) => db.query(t, p as unknown[]) as never })),
  };
}

/** Every restaurant's tables emptied, and the engine pointed at `outlet` (the test café unless told otherwise). */
export async function freshPgDb(outlet: Outlet = DEFAULT_OUTLET): Promise<CounterDb> {
  if (!driver) {
    const url = process.env.TEST_DATABASE_URL;
    driver = url ? createNeonDriver(url) : await pglite();
    useDriver(driver);
  }
  if (!migrated) { await migrate((fn) => driver!.withClient(fn)); migrated = true; }
  for (const o of OUTLETS) {
    await driver.query(`truncate ${[...LEDGER_TABLES, 'tombstones'].map((t) => `${o.schema}.${t}`).join(', ')}`);
    await driver.query(`update ${o.schema}.sync_state set rev = 0, epoch = gen_random_uuid()::text where id = 1`);
  }
  return pgDb(outlet);
}
export const testDriverKind = () => driver?.kind;
