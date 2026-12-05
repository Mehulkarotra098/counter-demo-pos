// The demo restaurants on Postgres: history written in one go, then kept trading without ever getting in the way.
import { beforeEach, describe, expect, it } from 'vitest';
import { setDb } from '../db/db';
import { addItem, checkoutCash, getActiveOrderId, newOrder } from '../db/repo';
import { newId } from '../domain/ids';
import { outletBySlug } from '../domain/outlets';
import { dashboard } from '../server/dashboard';
import { advanceOutlet, rebuildOutlet } from '../server/demo';
import { pgDb } from '../server/pgdb';
import { inOutlet } from '../server/scope';
import { readChanges } from '../server/sync';
import { istAt } from '../sim/generate';
import { freshPgDb } from './pg';

const cafe = outletBySlug('counter-cafe')!;
const receipts = async () => (await pgDb(cafe).sales.toArray()).map((s) => s.receiptNo).sort();

describe('demo restaurants on Postgres', () => {
  beforeEach(async () => { setDb(await freshPgDb(cafe), cafe); });

  it('rebuilds a history, then trades on to "now" without touching the cart on screen', async () => {
    const morning = istAt('2026-12-05', 11, 0);
    const built = await rebuildOutlet(cafe, morning, 2);
    expect(built.sales).toBeGreaterThan(100);
    const first = await receipts();
    expect(new Set(first).size).toBe(first.length);

    // A cashier is mid-order on the register, then rings a sale of their own.
    const ctx = { actor: { role: 'cashier' as const, name: 'Asha Pawar' }, now: () => new Date(morning + 60_000) };
    const menu = await pgDb(cafe).menu.toArray();
    const cart = await inOutlet(cafe, () => newOrder(ctx));
    await inOutlet(cafe, () => addItem(ctx, cart.id, menu[0]!.id, {}));
    const mine = await inOutlet(cafe, async () => { const o = await newOrder(ctx); await addItem(ctx, o.id, menu[1]!.id, {}); return o; });
    const sale = await inOutlet(cafe, () => checkoutCash(ctx, { orderId: mine.id, tendered: 100000, opId: newId('op') }));
    // The register's cart is whatever the cashier last opened.
    await pgDb(cafe).meta.put({ key: 'activeOrderId', value: cart.id });

    const later = istAt('2026-12-05', 15, 0);
    const res = await advanceOutlet(cafe, later, true);
    expect(res?.events).toBeGreaterThan(20);
    const after = await receipts();
    expect(after.length).toBeGreaterThan(first.length + 10);
    expect(new Set(after).size).toBe(after.length); // generator and cashier share one receipt series, no repeats
    expect(after).toContain(sale.sale.receiptNo);
    expect(await inOutlet(cafe, () => getActiveOrderId())).toBe(cart.id);
    expect((await pgDb(cafe).orders.get(cart.id))?.lines).toHaveLength(1);

    // Nothing more is due a moment later.
    expect((await advanceOutlet(cafe, later + 1000, true))?.events ?? 0).toBe(0);
  }, 120_000);

  it('the dashboard reconciles with the ledger: payments equal sales, totals equal the rows', async () => {
    const now = Date.now();
    const udupi = outletBySlug('udupi-tiffin')!;
    await rebuildOutlet(cafe, now, 8);
    await rebuildOutlet(udupi, now, 8);
    const d = await dashboard('7d', null, now);
    const rows = [...(await pgDb(cafe).sales.toArray()), ...(await pgDb(udupi).sales.toArray())].filter((s) => s.businessDate >= d.range.from && s.businessDate <= d.range.to);
    expect(d.kpis.orders).toBe(rows.length);
    expect(d.kpis.sales).toBe(rows.reduce((a, s) => a + s.totals.total, 0));
    expect(d.kpis.cash + d.kpis.upi).toBe(d.kpis.sales);
    expect(d.kpis.net).toBe(d.kpis.sales - d.kpis.refunds);
    expect(d.series).toHaveLength(7);
    expect(d.outlets.find((o) => o.slug === 'udupi-tiffin')!.orders).toBeGreaterThan(d.outlets.find((o) => o.slug === 'counter-cafe')!.orders);
    expect(d.topItems.length).toBeGreaterThan(5);
    expect(d.shifts.length).toBeGreaterThanOrEqual(12);
    expect(d.heatmap.reduce((a, x) => a + x.orders, 0)).toBeGreaterThan(rows.length - 1);
    expect(d.prevKpis.orders).toBeGreaterThan(0); // 8 days of history: the previous week has its last day
    const one = await dashboard('today', 'udupi-tiffin', now);
    expect(one.outlets).toHaveLength(1);
    expect(one.kpis.orders).toBe(one.outlets[0]!.live.todayOrders);
  }, 180_000);

  it('a register loads only the working day, not the whole history', async () => {
    const now = Date.now();
    await rebuildOutlet(cafe, now, 3);
    const all = await pgDb(cafe).sales.count();
    const snap = await readChanges(cafe, 0, null);
    const loaded = snap.rows.sales?.length ?? 0;
    expect(loaded).toBeLessThan(all);
    expect(snap.rows.menu?.length).toBe(33);
    const cut = new Date(now - 36 * 3600_000).toISOString();
    const open = (snap.rows.shifts as { id: string; status: string }[]).filter((s) => s.status === 'open').map((s) => s.id);
    for (const s of snap.rows.sales as { createdAt: string; shiftId: string }[]) expect(s.createdAt >= cut || open.includes(s.shiftId)).toBe(true);
  }, 120_000);
});
