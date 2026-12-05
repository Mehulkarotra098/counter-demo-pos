import { LEDGER_TABLES, TABLES, type CounterDb, type LedgerTable } from '../db/db';
import { createMemoryDb, type MemoryDb } from '../db/memory';
import { ensureSetup } from '../db/repo';
import { businessDate } from '../domain/businessDate';
import { SHOWCASE, type Outlet } from '../domain/outlets';
import { SIM_META_KEY, addDays, istAt, simulate, type SimState } from '../sim/generate';
import { driver } from './driver';
import { ensureSchema, pgDb } from './pgdb';
import { ident } from './schema';
import { inScope } from './scope';

/**
 * Keeps the demo restaurants trading.
 *
 * - `rebuildOutlet`: a fresh history (HISTORY_DAYS days up to now), played through the engine in memory and then
 *   written to the restaurant's schema in one transaction. Every device reloads.
 * - `advanceOutlet`: plays the restaurant on from where it stopped to "now". Under the restaurant's write lock it
 *   loads only the working set the engine needs (counters, menu, the open shift and everything in it, unfinished
 *   kitchen tickets, open issues), plays forward in memory, and writes back only what changed. Registers see the new
 *   orders like any other device's, through the change feed. The cart on someone's screen is never touched.
 *
 * Nothing here bypasses the engine: the rows written are exactly what the engine produced.
 */
export const HISTORY_DAYS = 35;
export const BUILT_KEY = 'demoBuiltAt';
/** A rebuild replaces a restaurant's whole history, so it can't be repeated more often than this. */
export const REBUILD_COOLDOWN_MS = 10 * 60_000;
/** Older days are removed so a demo that runs for months stays small. */
const KEEP_DAYS = 42;
/** Don't bother re-checking a restaurant more often than this. */
const ADVANCE_EVERY_MS = 45_000;
const CHUNK = 400;

type Rows = Partial<Record<LedgerTable, unknown[]>>;
const keyOf = (t: LedgerTable, r: unknown) => String((r as Record<string, unknown>)[TABLES[t].key]);
const memRows = (m: CounterDb, t: LedgerTable) => [...(m as unknown as MemoryDb).rows(t).values()];

/** Moves a finished day out of the generator's memory (it stays small; the engine never needs closed days). */
function archiver(mem: CounterDb, out: Rows, archived: Set<string>, unchanged: (t: LedgerTable, k: string, v: unknown) => boolean = () => false) {
  return () => {
    const openShift = memRows(mem, 'shifts').find((s) => (s as { status: string }).status === 'open') as { id: string } | undefined;
    for (const t of LEDGER_TABLES) {
      if (t === 'menu' || t === 'meta') continue;
      const map = (mem as unknown as MemoryDb).rows(t);
      for (const [k, v] of map) {
        const row = v as { shiftId?: string; status?: string; id?: string };
        // Keep whatever an open shift (one the generator couldn't close) or an open issue still needs.
        if (openShift && (row.shiftId === openShift.id || (t === 'shifts' && row.id === openShift.id))) continue;
        if (t === 'issues' && row.status === 'open') continue;
        if (t === 'tickets' && row.status !== 'ready') continue;
        if (t !== 'ops' && !unchanged(t, k, v)) (out[t] ??= []).push(v);
        archived.add(`${t}:${k}`);
        map.delete(k);
      }
    }
  };
}

async function writeRows(db: CounterDb, rows: Rows) {
  for (const t of LEDGER_TABLES) {
    const list = rows[t] ?? [];
    for (let i = 0; i < list.length; i += CHUNK) await db.table(t).bulkPut(list.slice(i, i + CHUNK));
  }
}

/** A new history for one restaurant, replacing everything it had. Takes a few seconds per restaurant. */
export async function rebuildOutlet(outlet: Outlet, now = Date.now(), days = HISTORY_DAYS) {
  if (!outlet.sim) throw new Error(`${outlet.name} has no demo trading profile.`);
  const mem = createMemoryDb();
  const out: Rows = {};
  const started = Date.now();
  const res = await inScope({ db: mem, outlet }, async () => {
    await ensureSetup();
    const today = businessDate(new Date(now));
    return simulate(outlet, { from: istAt(addDays(today, -days), 4), to: now, onDayClosed: archiver(mem, out, new Set()) });
  });
  for (const t of LEDGER_TABLES) (out[t] ??= []).push(...memRows(mem, t));
  const generatedMs = Date.now() - started;
  await ensureSchema();
  const pg = pgDb(outlet);
  await pg.transaction('rw', null, async () => {
    for (const t of LEDGER_TABLES) await pg.table(t).clear(); // also moves every device to a fresh full load
    await writeRows(pg, out);
    await pg.meta.put({ key: BUILT_KEY, value: new Date(started).toISOString() });
  });
  return { outlet: outlet.slug, events: res.events, sales: out.sales?.length ?? 0, generatedMs, totalMs: Date.now() - started };
}

/** The working set: what the engine reads while trading on from the last moment played. */
async function loadWorkingSet(pg: CounterDb): Promise<Rows> {
  const open = await pg.shifts.where('status').equals('open').toArray();
  const ids = open.map((s) => s.id);
  const byShift = async <K extends 'orders' | 'sales' | 'tenders' | 'refunds'>(t: K) => (ids.length ? pg[t].where('shiftId').anyOf(ids).toArray() : []);
  const tenders = await byShift('tenders');
  return {
    meta: await pg.meta.toArray(),
    menu: await pg.menu.toArray(),
    shifts: open,
    orders: await byShift('orders'),
    sales: await byShift('sales'),
    tenders,
    refunds: await byShift('refunds'),
    merchant: tenders.length ? await pg.merchant.where('forTenderId').anyOf(tenders.map((t) => t.id)).toArray() : [],
    tickets: await pg.tickets.where('status').anyOf(['new', 'preparing']).toArray(),
    issues: await pg.issues.where('status').equals('open').toArray(),
  };
}

const lastTried = new Map<string, number>();

/**
 * Plays one restaurant on to `now`. Cheap when nothing is due (one small query). Returns what was played, or
 * null when it was checked too recently or the restaurant has no generated history yet.
 */
export async function advanceOutlet(outlet: Outlet, now = Date.now(), force = false) {
  if (!outlet.sim) return null;
  if (!force && now - (lastTried.get(outlet.slug) ?? 0) < ADVANCE_EVERY_MS) return null;
  lastTried.set(outlet.slug, now);
  await ensureSchema();
  const schema = ident(outlet.schema);
  const head = await driver().query<{ value: SimState | null }>(`select doc->'value' as value from ${schema}.meta where key = $1`, [SIM_META_KEY]);
  const clock = head.rows[0]?.value?.clock;
  if (clock === undefined) return null; // never built: the admin panel offers "Build demo history"
  if (!force && now - clock < ADVANCE_EVERY_MS) return null;

  const pg = pgDb(outlet);
  const result = await pg.transaction('rw', null, async () => {
    const working = await loadWorkingSet(pg);
    const st = working.meta?.find((m) => (m as { key: string }).key === SIM_META_KEY) as { value: SimState } | undefined;
    if (!st || now - st.value.clock < 5_000) return { outlet: outlet.slug, events: 0 };
    const mem = createMemoryDb();
    (mem as unknown as MemoryDb).replaceAll(working);
    const before = new Map<string, string>();
    for (const t of LEDGER_TABLES) for (const r of working[t] ?? []) before.set(`${t}:${keyOf(t, r)}`, JSON.stringify(r));
    const out: Rows = {};
    const archived = new Set<string>();
    const same = (t: LedgerTable, k: string, v: unknown) => before.get(`${t}:${k}`) === JSON.stringify(v);
    const res = await inScope({ db: mem, outlet }, () => simulate(outlet, { from: st.value.clock, to: now, onDayClosed: archiver(mem, out, archived, same) }));
    // Write back only rows that are new or changed.
    for (const t of LEDGER_TABLES) {
      for (const r of memRows(mem, t)) {
        const k = `${t}:${keyOf(t, r)}`;
        if (before.get(k) !== JSON.stringify(r)) (out[t] ??= []).push(r);
      }
    }
    await writeRows(pg, out);
    return { outlet: outlet.slug, events: res.events, written: Object.values(out).reduce((n, l) => n + (l?.length ?? 0), 0) };
  });
  await pruneOld(outlet, now);
  return result;
}

/** Keeps every demo restaurant current. Restaurants have separate locks, so they are played side by side. */
export async function advanceAll(now = Date.now()) {
  return Promise.all(SHOWCASE.map((o) => advanceOutlet(o, now).catch((e) => { console.error(`[counter] demo advance ${o.slug} failed`, e); return null; })));
}

const prunedOn = new Map<string, string>();
/** Removes days older than KEEP_DAYS, once a day. Registers never hold rows that old, so no device needs telling. */
async function pruneOld(outlet: Outlet, now: number) {
  const today = businessDate(new Date(now));
  if (prunedOn.get(outlet.slug) === today) return;
  prunedOn.set(outlet.slug, today);
  const cut = addDays(today, -KEEP_DAYS);
  const cutIso = new Date(istAt(cut, 4)).toISOString();
  const s = ident(outlet.schema);
  const q = driver().query.bind(driver());
  await q(`delete from ${s}.orders where business_date < $1 and status in ('completed', 'voided')`, [cut]);
  await q(`delete from ${s}.sales where business_date < $1`, [cut]);
  await q(`delete from ${s}.shifts where business_date < $1 and status = 'closed'`, [cut]);
  for (const [t, col] of [['tenders', 'created_at'], ['refunds', 'created_at'], ['tickets', 'created_at'], ['merchant', 'received_at'], ['prints', 'requested_at'], ['audit', 'at']] as const) {
    await q(`delete from ${s}.${t} where ${col} < $1`, [cutIso]);
  }
  await q(`delete from ${s}.issues where status = 'resolved' and created_at < $1`, [cutIso]);
  await q(`delete from ${s}.ops where (doc->>'at') < $1`, [new Date(now - 3 * 86_400_000).toISOString()]);
}
