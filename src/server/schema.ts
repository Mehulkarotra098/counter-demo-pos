import { LEDGER_TABLES, TABLES, type TableSpec } from '../db/db';
import { OUTLETS } from '../domain/outlets';
import type { SqlClient } from './driver';

/**
 * The Postgres schema, generated from the same table list the engine uses (src/db/db.ts) so the two can't drift.
 * Each restaurant (src/domain/outlets.ts) gets its own Postgres schema (o_counter_cafe, o_udupi_tiffin, …) holding
 * the tables below; `public.schema_meta` records the version.
 *
 * Each ledger table keeps the full record in `doc` (jsonb), exactly as the engine writes it, plus:
 * - `rev`: the change number of the transaction that last wrote the row. Devices ask for "everything after rev N".
 * - generated columns for the fields the engine looks up by (status, order_id, shift_id, …), each indexed. The
 *   fields that must never repeat (sales.order_id, sales.receipt_no, refunds.sale_id, tickets.code, merchant.ref)
 *   have UNIQUE indexes, so Postgres itself refuses a second sale for an order or a reused receipt number.
 *
 * `sync_state` holds the latest change number and an `epoch` that changes on a reset or restore (devices then
 * reload everything). `tombstones` records single deleted rows so other devices drop them too.
 */
export const SCHEMA_VERSION = 2;
export const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Bad identifier ${s}`);
  return s;
};

function tableDdl(name: string, spec: TableSpec): string[] {
  const t = ident(name);
  const cols = Object.entries(spec.columns).map(([field, col]) => `  ${ident(col)} text generated always as (doc->>'${field}') stored`);
  const out = [
    `create table if not exists ${t} (\n  ${ident(spec.keyColumn)} text primary key,\n  doc jsonb not null,\n  rev bigint not null${cols.length ? ',\n' + cols.join(',\n') : ''}\n)`,
    `create index if not exists ${t}_rev_idx on ${t} (rev)`,
  ];
  for (const [field, col] of Object.entries(spec.columns)) {
    const unique = spec.unique.includes(field);
    out.push(`create ${unique ? 'unique ' : ''}index if not exists ${t}_${col}_${unique ? 'key' : 'idx'} on ${t} (${col})`);
  }
  return out;
}

/**
 * One outlet's tables. Run with `search_path` set to the outlet's schema (see `migrate`), so the same statements
 * create the same tables for every restaurant.
 */
export function outletStatements(): string[] {
  return [
    `create table if not exists sync_state (id int primary key check (id = 1), rev bigint not null default 0, epoch text not null, updated_at timestamptz not null default now())`,
    `insert into sync_state (id, rev, epoch) values (1, 0, gen_random_uuid()::text) on conflict (id) do nothing`,
    `create table if not exists tombstones (tbl text not null, pk text not null, rev bigint not null, primary key (tbl, pk))`,
    `create index if not exists tombstones_rev_idx on tombstones (rev)`,
    ...LEDGER_TABLES.flatMap((t) => tableDdl(t, TABLES[t])),
    // Read-only views for people looking at the data in the Neon console. Amounts in rupees.
    `create or replace view sales_report as
      select receipt_no, business_date, created_at, doc->>'cashier' as cashier, doc->>'orderType' as order_type,
             (doc->'totals'->>'subtotal')::numeric / 100 as subtotal_rupees, (doc->'totals'->>'discount')::numeric / 100 as discount_rupees,
             (doc->'totals'->>'tax')::numeric / 100 as synthetic_tax_rupees, (doc->'totals'->>'total')::numeric / 100 as total_rupees, shift_id, order_id
      from sales`,
    `create or replace view shifts_report as
      select id, status, business_date, opened_at, doc->>'openedBy' as opened_by, (doc->>'openingFloat')::numeric / 100 as opening_float_rupees,
             doc->'close'->>'closedAt' as closed_at, (doc->'close'->>'expectedCash')::numeric / 100 as expected_cash_rupees,
             (doc->'close'->>'countedCash')::numeric / 100 as counted_cash_rupees, (doc->'close'->>'variance')::numeric / 100 as variance_rupees
      from shifts`,
  ];
}

/** Version 1 kept a single outlet's tables in `public`. Each restaurant now has its own schema. */
const DROP_V1 = [
  'drop view if exists public.sales_report, public.shifts_report',
  `drop table if exists ${[...LEDGER_TABLES, 'sync_state', 'tombstones'].map((t) => `public.${t}`).join(', ')}`,
];

const MIGRATION_LOCK = 746_001;

/** Creates or updates the schema. Safe to run from several places at once: a lock lets one of them do it. */
export async function migrate(withClient: <R>(fn: (c: SqlClient) => Promise<R>) => Promise<R>) {
  await withClient(async (c) => {
    await c.query('begin');
    try {
      await c.query('select pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
      await c.query('create table if not exists public.schema_meta (id int primary key check (id = 1), version int not null, migrated_at timestamptz not null default now())');
      const v = (await c.query<{ version: number }>('select version from public.schema_meta where id = 1')).rows[0]?.version ?? 0;
      if (v < 2) for (const s of DROP_V1) await c.query(s);
      for (const o of OUTLETS) {
        await c.query(`create schema if not exists ${ident(o.schema)}`);
        await c.query(`set local search_path to ${ident(o.schema)}`);
        for (const s of outletStatements()) await c.query(s);
      }
      await c.query('set local search_path to public');
      await c.query(`insert into public.schema_meta (id, version) values (1, ${SCHEMA_VERSION}) on conflict (id) do update set version = excluded.version, migrated_at = now()`);
      await c.query('commit');
    } catch (e) {
      await c.query('rollback').catch(() => {});
      throw e;
    }
  });
}

/** True when the database already has this schema version. */
export async function schemaIsCurrent(c: SqlClient) {
  const t = await c.query<{ t: string | null }>(`select to_regclass('public.schema_meta')::text as t`);
  if (!t.rows[0]?.t) return false;
  const v = await c.query<{ version: number }>('select version from public.schema_meta where id = 1');
  if ((v.rows[0]?.version ?? 0) < SCHEMA_VERSION) return false;
  // A restaurant added to the list later gets its schema on the next start.
  const have = await c.query<{ n: number }>('select count(*)::int as n from pg_namespace where nspname = any($1::text[])', [OUTLETS.map((o) => o.schema)]);
  return have.rows[0]!.n === OUTLETS.length;
}
