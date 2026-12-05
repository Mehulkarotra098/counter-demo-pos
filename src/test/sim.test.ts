// The demo generator: history built through the real engine, deterministic, coherent, and light enough to ship.
import { describe, expect, it } from 'vitest';
import { createMemoryDb } from '../db/memory';
import { LEDGER_TABLES, type LedgerTable, setDb } from '../db/db';
import { ensureSetup } from '../db/repo';
import { outletBySlug } from '../domain/outlets';
import { addDays, istAt, simulate } from '../sim/generate';
import { businessDate } from '../domain/businessDate';

async function build(slug: string, days: number, now: number) {
  const outlet = outletBySlug(slug)!;
  const mem = createMemoryDb();
  setDb(mem, outlet);
  await ensureSetup();
  const archive: Partial<Record<LedgerTable, unknown[]>> = {};
  const today = businessDate(new Date(now));
  const t0 = performance.now();
  const res = await simulate(outlet, {
    from: istAt(addDays(today, -days), 4), to: now,
    onDayClosed: () => {
      for (const t of LEDGER_TABLES) {
        if (t === 'menu' || t === 'meta') continue;
        const m = (mem as unknown as { rows(t: string): Map<string, unknown> }).rows(t);
        if (t !== 'ops') (archive[t] ??= []).push(...m.values());
        m.clear();
      }
    },
  });
  return { outlet, mem, archive, res, ms: performance.now() - t0 };
}

describe('demo generator', () => {
  it('builds 35 days of coherent history for the busiest restaurant quickly', async () => {
    const now = istAt('2026-12-05', 15, 30);
    const { mem, archive, res, ms } = await build('udupi-tiffin', 35, now);
    const live = (t: LedgerTable) => [...(mem as unknown as { rows(t: string): Map<string, unknown> }).rows(t).values()];
    const sales = [...(archive.sales ?? []), ...live('sales')] as { receiptNo: string; businessDate: string; totals: { total: number } }[];
    const shifts = [...(archive.shifts ?? []), ...live('shifts')] as { status: string; close?: { variance: number } }[];
    const bytes = LEDGER_TABLES.reduce((n, t) => n + JSON.stringify([...(archive[t] ?? []), ...live(t)]).length, 0);
    const todayBytes = LEDGER_TABLES.reduce((n, t) => n + JSON.stringify(live(t)).length, 0);
    console.log(`udupi 35 days: ${res.events} events in ${Math.round(ms)} ms; ${sales.length} sales; ${(bytes / 1e6).toFixed(1)} MB total; today in memory ${(todayBytes / 1e6).toFixed(2)} MB`);
    // Receipt numbers run without gaps or repeats across the whole history.
    const nums = sales.map((s) => Number(s.receiptNo.split('-')[1])).sort((a, b) => a - b);
    expect(nums[0]).toBe(1);
    expect(new Set(nums).size).toBe(nums.length);
    expect(nums[nums.length - 1]).toBe(nums.length);
    // One closed shift per past day, today's still open.
    expect(shifts.filter((s) => s.status === 'closed')).toHaveLength(35);
    expect(shifts.filter((s) => s.status === 'open')).toHaveLength(1);
    expect(sales.length).toBeGreaterThan(35 * 100);
    // Every UPI attempt that ended in cash is checked within the day: nothing stays open from a closed day.
    const issues = [...(archive.issues ?? []), ...live('issues')] as { status: string; shiftId: string }[];
    const openShiftIds = new Set((live('shifts') as { id: string; status: string }[]).filter((x) => x.status === 'open').map((x) => x.id));
    expect(issues.length).toBeGreaterThan(20);
    expect(issues.filter((i) => i.status === 'open' && !openShiftIds.has(i.shiftId))).toEqual([]);
    // Refunds really happen (they are planned only on cash sales, which the engine can refund).
    expect((archive.refunds ?? []).length + live('refunds').length).toBeGreaterThan(5);
    expect(ms).toBeLessThan(60_000);
  }, 120_000);

  it('the same day always comes out the same, played at once or in pieces', async () => {
    const day = '2026-11-20';
    const once = await build('chaat-gali', 0, istAt(day, 23, 59));
    const sum = (r: Awaited<ReturnType<typeof build>>) => {
      const s = [...((r.archive.sales ?? []) as { totals: { total: number } }[]), ...([...(r.mem as unknown as { rows(t: string): Map<string, { totals: { total: number } }> }).rows('sales').values()])];
      return [s.length, s.reduce((a, x) => a + x.totals.total, 0)];
    };
    const outlet = outletBySlug('chaat-gali')!;
    const mem = createMemoryDb();
    setDb(mem, outlet);
    await ensureSetup();
    for (const h of [11, 14, 18, 23]) await simulate(outlet, { from: istAt(day, 4), to: istAt(day, h, 59) });
    const pieces = { ...once, mem, archive: {} } as Awaited<ReturnType<typeof build>>;
    expect(sum(pieces)).toEqual(sum(once));
    expect(sum(once)[0]).toBeGreaterThan(50);
  }, 60_000);
});
