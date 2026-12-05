import { MIRRORED_TABLES, TABLES, type LedgerTable } from '../db/db';
import { driver } from './driver';
import { ensureSchema } from './pgdb';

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

export async function readChanges(since: number, epoch: string | null): Promise<SyncPayload> {
  await ensureSchema();
  const d = driver();
  // Cheap check first: most polls find nothing new.
  const head = (await d.query<{ rev: string; epoch: string }>('select rev, epoch from sync_state where id = 1')).rows[0]!;
  if (epoch === head.epoch && since === Number(head.rev)) return { epoch, rev: since, full: false, rows: {}, deletes: {} };

  return d.withClient(async (c) => {
    // One consistent snapshot: the rows and the change number they belong to.
    await c.query('begin isolation level repeatable read read only');
    try {
      const st = (await c.query<{ rev: string; epoch: string }>('select rev, epoch from sync_state where id = 1')).rows[0]!;
      const rev = Number(st.rev);
      const full = epoch !== st.epoch || since <= 0 || since > rev;
      const out: SyncPayload = { epoch: st.epoch, rev, full, rows: {}, deletes: {} };
      if (full || since < rev) {
        const sql = MIRRORED_TABLES.map((t) => `select '${t}' as t, doc from ${t}${full ? '' : ' where rev > $1'}`).join('\nunion all\n');
        const r = await c.query<{ t: LedgerTable; doc: unknown }>(sql, full ? [] : [since]);
        for (const row of r.rows) (out.rows[row.t] ??= []).push(row.doc);
        if (!full) {
          const dels = await c.query<{ tbl: LedgerTable; pk: string }>('select tbl, pk from tombstones where rev > $1', [since]);
          for (const x of dels.rows) if (x.tbl in TABLES && x.tbl !== 'ops') (out.deletes[x.tbl] ??= []).push(x.pk);
        }
      }
      await c.query('commit');
      return out;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      throw e;
    }
  });
}
