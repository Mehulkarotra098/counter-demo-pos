import { MIRRORED_TABLES, TABLES, type LedgerTable } from '../db/db';
import type { Outlet } from '../domain/outlets';
import { driver, type SqlClient } from './driver';
import { ensureSchema } from './pgdb';
import { ident } from './schema';

/**
 * What a device needs to bring its mirror up to date.
 * - `full`: replace everything (first load, after a reset or restore, or when the device is out of step).
 * - otherwise: rows written after the device's `rev`, plus keys deleted since then.
 */
export interface SyncPayload {
  epoch: string;
  rev: number;
  full: boolean;
  rows: Partial<Record<LedgerTable, unknown[]>>;
  deletes: Partial<Record<LedgerTable, string[]>>;
}

/**
 * A register only needs the working day, not the restaurant's whole history (which the admin panel reads in
 * aggregate instead). A full load therefore sends the menu and settings, everything in the open shift, and the
 * last RECENT_HOURS of activity. Without this window a busy month would outgrow a single response.
 */
const RECENT_HOURS = 36;
/** A catch-up larger than this is sent as a fresh (windowed) full load instead. */
const MAX_DELTA_ROWS = 2500;

function windowed(schema: string, t: LedgerTable): string {
  const open = `(select id from ${schema}.shifts where status = 'open')`;
  switch (t) {
    case 'menu': case 'meta': return 'true';
    // Any shift whose orders or sales are being sent comes too, however long ago it opened.
    case 'shifts': return `status = 'open' or opened_at >= $1 or id in (select shift_id from ${schema}.orders where updated_at >= $1) or id in (select shift_id from ${schema}.sales where created_at >= $1)`;
    case 'orders': return `shift_id in ${open} or updated_at >= $1`;
    case 'sales': case 'tenders': case 'refunds': return `shift_id in ${open} or created_at >= $1`;
    case 'tickets': return `status <> 'ready' or created_at >= $1`;
    case 'issues': return `status = 'open' or created_at >= $1`;
    case 'merchant': return `received_at >= $1`;
    case 'prints': return `requested_at >= $1`;
    case 'audit': return `at >= $1`;
    default: return 'false';
  }
}

async function fullRows(c: SqlClient, schema: string) {
  const cut = new Date(Date.now() - RECENT_HOURS * 3600_000).toISOString();
  const sql = MIRRORED_TABLES.map((t) => `select '${t}' as t, doc from ${schema}.${t} where ${windowed(schema, t)}`).join('\nunion all\n');
  return (await c.query<{ t: LedgerTable; doc: unknown }>(sql, [cut])).rows;
}

export async function readChanges(outlet: Outlet, since: number, epoch: string | null): Promise<SyncPayload> {
  await ensureSchema();
  const schema = ident(outlet.schema);
  const d = driver();
  // Cheap check first: most polls find nothing new.
  const head = (await d.query<{ rev: string; epoch: string }>(`select rev, epoch from ${schema}.sync_state where id = 1`)).rows[0]!;
  if (epoch === head.epoch && since === Number(head.rev)) return { epoch, rev: since, full: false, rows: {}, deletes: {} };

  return d.withClient(async (c) => {
    // One consistent snapshot: the rows and the change number they belong to.
    await c.query('begin isolation level repeatable read read only');
    try {
      const st = (await c.query<{ rev: string; epoch: string }>(`select rev, epoch from ${schema}.sync_state where id = 1`)).rows[0]!;
      const rev = Number(st.rev);
      let full = epoch !== st.epoch || since <= 0 || since > rev;
      const out: SyncPayload = { epoch: st.epoch, rev, full, rows: {}, deletes: {} };
      let rows: { t: LedgerTable; doc: unknown }[] = [];
      if (!full && since < rev) {
        const sql = MIRRORED_TABLES.map((t) => `select '${t}' as t, doc from ${schema}.${t} where rev > $1`).join('\nunion all\n');
        rows = (await c.query<{ t: LedgerTable; doc: unknown }>(sql, [since])).rows;
        if (rows.length > MAX_DELTA_ROWS) full = true;
        else {
          const dels = await c.query<{ tbl: LedgerTable; pk: string }>(`select tbl, pk from ${schema}.tombstones where rev > $1`, [since]);
          for (const x of dels.rows) if (x.tbl in TABLES && x.tbl !== 'ops') (out.deletes[x.tbl] ??= []).push(x.pk);
        }
      }
      if (full) { out.full = true; rows = await fullRows(c, schema); }
      for (const row of rows) (out.rows[row.t] ??= []).push(row.doc);
      await c.query('commit');
      return out;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      throw e;
    }
  });
}
