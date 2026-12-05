import { AsyncLocalStorage } from 'node:async_hooks';
import { LEDGER_TABLES, TABLES, type CounterDb, type LedgerTable, type TableSpec } from '../db/db';
import {
  ConstraintError, LazyCollection, fieldOf, orderRows, type Collection, type Key, type Mode, type Table, type WhereClause,
} from '../db/store';
import { driver, type SqlClient } from './driver';
import type { Outlet } from '../domain/outlets';
import { ident, migrate, schemaIsCurrent } from './schema';

/**
 * The engine's database on Neon Postgres.
 *
 * Every write transaction:
 * 1. takes one transaction-scoped advisory lock for its outlet, so one restaurant's writes run one at a time, as they
 *    did in the browser (receipt, ticket and token numbers come from counters in `meta` and must never collide),
 *    while different restaurants never wait for each other;
 * 2. bumps `sync_state.rev` once and stamps every row it writes with that number;
 * 3. commits everything or nothing. A unique-index violation (a second sale for an order) rolls it all back.
 *
 * Each restaurant has its own schema (o_counter_cafe, …) and its own instance of this class; every table name in
 * the SQL is qualified with that schema.
 *
 * The current transaction travels in AsyncLocalStorage, so engine helpers (`metaGet`, `nextSeq`, `audit`, …) and
 * nested engine calls join their caller's transaction exactly as they did under Dexie.
 */
const OUTLET_LOCK = 746_002;

interface TxState {
  schema: string;
  client: SqlClient;
  mode: Mode;
  rev: number | null;
  resetEpoch: boolean;
}
const als = new AsyncLocalStorage<TxState>();

let schemaReady: Promise<void> | null = null;
/** Creates the schema on first use if `npm run db:migrate` hasn't been run against this database. */
export function ensureSchema() {
  return (schemaReady ??= (async () => {
    const d = driver();
    if (!(await d.withClient(schemaIsCurrent))) await migrate((fn) => d.withClient(fn));
  })().catch((e) => { schemaReady = null; throw e; }));
}

function query<R = Record<string, unknown>>(text: string, params?: unknown[]) {
  const s = als.getStore();
  return s ? s.client.query<R>(text, params) : driver().query<R>(text, params);
}

function mapError(e: unknown): unknown {
  const err = e as { code?: string; constraint?: string } | null;
  if (err?.code === '23505') return new ConstraintError(`Already saved: a duplicate was blocked by the database (${err.constraint ?? 'unique key'}). Nothing was saved twice.`);
  return e;
}

async function currentRev(s: TxState): Promise<number> {
  if (s.mode !== 'rw') throw new Error('Tried to write inside a read-only transaction.');
  if (s.rev === null) {
    const r = await s.client.query<{ rev: string }>(`update ${s.schema}.sync_state set rev = rev + 1, updated_at = now() where id = 1 returning rev`);
    s.rev = Number(r.rows[0]!.rev);
  }
  return s.rev;
}

class PgDbImpl {
  readonly schema: string;
  constructor(readonly outlet: Outlet) {
    this.schema = ident(outlet.schema);
    for (const t of LEDGER_TABLES) (this as unknown as Record<string, unknown>)[t] = new PgTable(this, t, TABLES[t]);
  }
  table(name: LedgerTable): Table<unknown> {
    return (this as unknown as Record<string, Table<unknown>>)[name]!;
  }
  async transaction<R>(mode: Mode, ...rest: unknown[]): Promise<R> {
    const fn = rest[rest.length - 1] as () => Promise<R>;
    const outer = als.getStore();
    if (outer) {
      if (outer.schema !== this.schema) throw new Error('Tried to use two restaurants in one transaction.');
      if (mode === 'rw' && outer.mode !== 'rw') throw new Error('Tried to write inside a read-only transaction.');
      return fn();
    }
    await ensureSchema();
    return driver().withClient(async (client) => {
      await client.query(mode === 'rw' ? 'begin' : 'begin isolation level repeatable read read only');
      try {
        if (mode === 'rw') await client.query('select pg_advisory_xact_lock($1, $2)', [OUTLET_LOCK, this.outlet.lockKey]);
        const state: TxState = { schema: this.schema, client, mode, rev: null, resetEpoch: false };
        const result = await als.run(state, fn);
        if (state.resetEpoch) {
          await client.query(`update ${this.schema}.sync_state set epoch = gen_random_uuid()::text, updated_at = now() where id = 1`);
          await client.query(`delete from ${this.schema}.tombstones`);
        }
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw mapError(e);
      }
    });
  }
  /** @internal A write outside any transaction becomes its own small transaction. */
  write<R>(fn: (s: TxState) => Promise<R>): Promise<R> {
    const s = als.getStore();
    if (s) return fn(s);
    return this.transaction('rw', null, () => fn(als.getStore()!));
  }
}

class PgTable<T> implements Table<T> {
  private readonly t: string;
  private readonly pk: string;
  constructor(private readonly db: PgDbImpl, readonly name: LedgerTable, private readonly spec: TableSpec) {
    this.t = `${db.schema}.${name}`;
    this.pk = spec.keyColumn;
  }
  private keyOf(item: T): string {
    const k = fieldOf(item, this.spec.key);
    if (typeof k !== 'string' || !k) throw new ConstraintError(`${this.name}: missing primary key ${this.spec.key}.`);
    return k;
  }
  private async select(where = '', params: unknown[] = []): Promise<T[]> {
    await ensureSchema();
    const r = await query<{ doc: T }>(`select doc from ${this.t}${where ? ` where ${where}` : ''} order by ${this.pk} collate "C"`, params);
    return r.rows.map((x) => x.doc);
  }
  /** SQL for "field = $1": its own indexed column when it has one, otherwise the value inside doc. */
  private cond(field: string, sample: unknown, p: string, many = false) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(field)) throw new Error(`Bad field ${field}`);
    const col = (this.spec.columns as Record<string, string>)[field];
    if (typeof sample === 'string') return `${col ?? `doc->>'${field}'`} ${many ? `= any(${p}::text[])` : `= ${p}`}`;
    return many ? `doc->'${field}' = any(${p}::jsonb[])` : `doc->'${field}' = ${p}::jsonb`;
  }

  async get(key: string) {
    return (await this.select(`${this.pk} = $1`, [key]))[0];
  }
  async bulkGet(keys: readonly string[]) {
    const rows = await this.select(`${this.pk} = any($1::text[])`, [keys]);
    const byKey = new Map(rows.map((r) => [this.keyOf(r), r]));
    return keys.map((k) => byKey.get(k));
  }
  private async insert(items: readonly T[], upsert: boolean) {
    if (!items.length) return;
    for (const i of items) this.keyOf(i);
    await this.db.write(async (s) => {
      const rev = await currentRev(s);
      try {
        await s.client.query(
          `insert into ${this.t} (${this.pk}, doc, rev)
           select e->>'${this.spec.key}', e, $2 from jsonb_array_elements($1::jsonb) as e
           ${upsert ? `on conflict (${this.pk}) do update set doc = excluded.doc, rev = excluded.rev` : ''}`,
          [JSON.stringify(items), rev],
        );
      } catch (e) {
        throw mapError(e);
      }
    });
  }
  async add(item: T) {
    await this.insert([item], false);
    return this.keyOf(item);
  }
  async put(item: T) {
    await this.insert([item], true);
    return this.keyOf(item);
  }
  bulkAdd(items: readonly T[]) {
    return this.insert(items, false);
  }
  bulkPut(items: readonly T[]) {
    return this.insert(items, true);
  }
  async delete(key: string) {
    await this.db.write(async (s) => {
      const rev = await currentRev(s);
      const r = await s.client.query(`delete from ${this.t} where ${this.pk} = $1 returning ${this.pk}`, [key]);
      if (r.rows.length) {
        await s.client.query(`insert into ${this.db.schema}.tombstones (tbl, pk, rev) values ($1, $2, $3) on conflict (tbl, pk) do update set rev = excluded.rev`, [this.name, key, rev]);
      }
    });
  }
  async clear() {
    await this.db.write(async (s) => {
      await currentRev(s);
      await s.client.query(`delete from ${this.t}`);
      // Other devices reload everything rather than chase every deleted row.
      s.resetEpoch = true;
    });
  }
  async count() {
    await ensureSchema();
    const r = await query<{ n: number }>(`select count(*)::int as n from ${this.t}`);
    return r.rows[0]!.n;
  }
  toArray() {
    return this.select();
  }
  where(field: string): WhereClause<T> {
    return {
      equals: (value: Key | boolean) =>
        new LazyCollection(() => this.select(this.cond(field, value, '$1'), [typeof value === 'string' ? value : JSON.stringify(value)])),
      anyOf: (values: readonly Key[]) =>
        new LazyCollection(async () => {
          if (!values.length) return [];
          const strings = values.every((v) => typeof v === 'string');
          const rows = await this.select(this.cond(field, strings ? '' : 0, '$1', true), [strings ? values : values.map((v) => JSON.stringify(v))]);
          return orderRows(rows, field);
        }),
    };
  }
  filter(fn: (x: T) => boolean): Collection<T> {
    return new LazyCollection(() => this.select()).filter(fn);
  }
  orderBy(field: string): Collection<T> {
    return new LazyCollection(async () => orderRows(await this.select(), field));
  }
}

const g = globalThis as unknown as { __counterPgDbs?: Map<string, CounterDb> };
/** The Postgres-backed database for one restaurant (one object per outlet for this server process). */
export function pgDb(outlet: Outlet): CounterDb {
  const all = (g.__counterPgDbs ??= new Map());
  let db = all.get(outlet.slug);
  if (!db) all.set(outlet.slug, (db = new PgDbImpl(outlet) as unknown as CounterDb));
  return db;
}
