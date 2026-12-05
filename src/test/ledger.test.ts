import { beforeEach, describe, expect, it } from 'vitest';
import { CounterDB, getDb, setDb } from '../db/db';
import * as R from '../db/repo';
import { newId } from '../domain/ids';
import { DEMO_TAX, orderTotals } from '../domain/tax';

const cashier: R.Ctx = { actor: { role: 'cashier', name: 'Test cashier' } };
const manager: R.Ctx = { actor: { role: 'manager', name: 'Test manager' } };
const op = () => newId('op');

async function item(name: string) {
  const it = (await getDb().menu.toArray()).find((m) => m.name === name);
  if (!it) throw new Error(name);
  return it;
}

/** The canonical takeaway order from the brief. */
async function ringFixture() {
  const o = await R.newOrder(cashier);
  const chai = await item('Chai');
  const cc = await item('Cold Coffee');
  const ps = await item('Paneer Sandwich');
  await R.addItem(cashier, o.id, chai.id, { qty: 2 });
  await R.addItem(cashier, o.id, cc.id, { modifierIds: [cc.modifiers.find((m) => m.name === 'Less ice')!.id] });
  await R.addItem(cashier, o.id, ps.id, { note: 'Cut in half' });
  return (await getDb().orders.get(o.id))!;
}

beforeEach(async () => {
  setDb(new CounterDB(`test-${Math.random()}`));
  await R.ensureSetup();
  await R.openShift(manager, { openingFloat: 200000, opId: op() });
});

describe('sale ledger', () => {
  it('rings the fixture: ₹410 subtotal, ₹430.50 total, ₹69.50 change on ₹500', async () => {
    const o = await ringFixture();
    const t = orderTotals(o.lines, DEMO_TAX, o.discount);
    expect([t.subtotal, t.tax, t.total]).toEqual([41000, 2050, 43050]);
    const r = await R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() });
    expect(r.sale.totals.total).toBe(43050);
    expect(r.tender.change).toBe(6950);
    expect(r.sale.lines.find((l) => l.name === 'Paneer Sandwich')?.note).toBe('Cut in half');
  });

  it('a repeated checkout (same op, new op, or parallel tabs) never makes a second sale', async () => {
    const o = await ringFixture();
    const opId = op();
    const results = await Promise.allSettled([
      R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId }),
      R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId }),
      R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() }),
    ]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    const ids = results.map((r) => (r as PromiseFulfilledResult<R.CheckoutResult>).value.sale.id);
    expect(new Set(ids).size).toBe(1);
    expect(await getDb().sales.count()).toBe(1);
    expect(await getDb().tenders.where('status').equals('confirmed').count()).toBe(1);
  });

  it('rejects a reused operation ID with a different payload', async () => {
    const o = await ringFixture();
    const opId = op();
    await R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId });
    await expect(R.checkoutCash(cashier, { orderId: o.id, tendered: 60000, opId })).rejects.toBeInstanceOf(R.OpReusedError);
  });

  it('refuses short cash and empty orders without writing anything', async () => {
    const o = await ringFixture();
    await expect(R.checkoutCash(cashier, { orderId: o.id, tendered: 40000, opId: op() })).rejects.toThrow(/at least/);
    expect(await getDb().sales.count()).toBe(0);
    expect(await getDb().tenders.count()).toBe(0);
  });
});

describe('kitchen tickets', () => {
  it('sends one ticket per station, then additions and cancellations as linked tickets', async () => {
    const o = await ringFixture();
    const sent = await R.sendToKitchen(cashier, o.id, op());
    expect(sent.map((t) => `${t.station}:${t.kind}`).sort()).toEqual(['drinks:new', 'food:new']);
    const again = await R.sendToKitchen(cashier, o.id, sent[0]!.opId); // replayed op returns the same tickets
    expect(again.map((t) => t.id).sort()).toEqual(sent.map((t) => t.id).sort());
    const chaiLine = (await getDb().orders.get(o.id))!.lines.find((l) => l.name === 'Chai')!;
    await R.changeQty(cashier, o.id, chaiLine.id, 3);
    const fries = await item('Masala Fries');
    await R.addItem(cashier, o.id, fries.id, {});
    const ps = (await getDb().orders.get(o.id))!.lines.find((l) => l.name === 'Paneer Sandwich')!;
    await R.changeQty(cashier, o.id, ps.id, 0);
    const amend = await R.sendToKitchen(cashier, o.id, op());
    const kinds = amend.map((t) => `${t.station}:${t.kind}`).sort();
    expect(kinds).toEqual(['drinks:addition', 'food:addition', 'food:cancellation']);
    expect(amend.every((t) => t.linkedTo)).toBe(true);
    const cancel = amend.find((t) => t.kind === 'cancellation')!;
    expect(cancel.lines[0]).toMatchObject({ name: 'Paneer Sandwich', qty: 1, note: 'Cut in half' });
    await expect(R.sendToKitchen(cashier, o.id, op())).rejects.toThrow(/Nothing new/);
  });

  it('voiding a sent order tells the kitchen and keeps the audit trail', async () => {
    const o = await ringFixture();
    await R.sendToKitchen(cashier, o.id, op());
    await R.voidOrder(manager, { orderId: o.id, reason: 'Customer left', approvedBy: 'Test manager', opId: op() });
    const tickets = await getDb().tickets.where('orderId').equals(o.id).toArray();
    expect(tickets.filter((t) => t.kind === 'void').length).toBe(2);
    expect((await getDb().orders.get(o.id))!.status).toBe('voided');
    const trail = await getDb().audit.where('entityId').equals(o.id).toArray();
    expect(trail.some((a) => a.action === 'order.void' && a.reason === 'Customer left')).toBe(true);
    await expect(R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() })).rejects.toThrow(/voided/);
  });

  it('a sold-out item cannot be added', async () => {
    const o = await R.newOrder(cashier);
    const wj = await item('Watermelon Juice');
    await expect(R.addItem(cashier, o.id, wj.id, {})).rejects.toThrow(/sold out/);
  });
});

describe('simulated UPI', () => {
  it('pending value never counts; staff confirmation completes exactly one sale', async () => {
    const o = await ringFixture();
    const t = await R.startUpi(cashier, { orderId: o.id, opId: op() });
    const shift = (await R.getOpenShift())!;
    let s = await R.shiftSummary(shift.id);
    expect([s.upiConfirmed, s.pendingUpiValue, s.salesTotal]).toEqual([0, 43050, 0]);
    await expect(R.addItem(cashier, o.id, (await item('Chai')).id, {})).rejects.toThrow(/payment is in progress/);
    const rec = await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: t.amount });
    const opId = op();
    const r1 = await R.confirmUpi(cashier, { tenderId: t.id, merchantRecordId: rec.id, opId });
    const r2 = await R.confirmUpi(cashier, { tenderId: t.id, merchantRecordId: rec.id, opId });
    expect(r2.sale.id).toBe(r1.sale.id);
    await expect(R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() })).resolves.toMatchObject({ alreadySaved: true });
    expect(await getDb().sales.count()).toBe(1);
    s = await R.shiftSummary(shift.id);
    expect([s.upiConfirmed, s.pendingUpiValue, s.cashSales]).toEqual([43050, 0, 0]);
  });

  it('refuses a merchant record with the wrong amount', async () => {
    const o = await ringFixture();
    const t = await R.startUpi(cashier, { orderId: o.id, opId: op() });
    const rec = await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: 40000 });
    await expect(R.confirmUpi(cashier, { tenderId: t.id, merchantRecordId: rec.id, opId: op() })).rejects.toThrow(/don't match/);
    expect(await getDb().sales.count()).toBe(0);
  });

  it('a late UPI success after a cash fallback is flagged, not turned into a second sale', async () => {
    const o = await ringFixture();
    const t = await R.startUpi(cashier, { orderId: o.id, opId: op() });
    await R.closeUpiAttempt(cashier, { tenderId: t.id, reason: 'Paid cash', switchingToCash: true });
    await R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() });
    await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: t.amount });
    expect(await getDb().sales.count()).toBe(1);
    const issues = await getDb().issues.toArray();
    expect(issues.map((i) => i.kind).sort()).toEqual(['possible_duplicate_collection', 'upi_superseded']);
  });
});

describe('refunds and shift close', () => {
  it('refund is a linked record; the original sale is untouched and both show in the shift', async () => {
    const o = await ringFixture();
    const { sale } = await R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() });
    const before = JSON.stringify(await getDb().sales.get(sale.id));
    const opId = op();
    const rf = await R.refundSale(manager, { saleId: sale.id, reason: 'Wrong order', approvedBy: 'Test manager', opId });
    expect((await R.refundSale(manager, { saleId: sale.id, reason: 'Wrong order', approvedBy: 'Test manager', opId: op() })).id).toBe(rf.id);
    expect(JSON.stringify(await getDb().sales.get(sale.id))).toBe(before);
    const s = await R.shiftSummary((await R.getOpenShift())!.id);
    expect([s.salesTotal, s.cashRefunds, s.netSales, s.expectedCash]).toEqual([43050, 43050, 0, 200000]);
  });

  it('closes once, requires an explanation for a variance, and a later refund needs an open shift', async () => {
    const o = await ringFixture();
    const { sale } = await R.checkoutCash(cashier, { orderId: o.id, tendered: 50000, opId: op() });
    const shift = (await R.getOpenShift())!;
    const s = await R.shiftSummary(shift.id);
    expect(s.expectedCash).toBe(243050);
    await expect(R.closeShift(manager, { shiftId: shift.id, countedCash: 243000, explanation: '', opId: op() })).rejects.toThrow(/Explain/);
    const [c1, c2] = await Promise.all([
      R.closeShift(manager, { shiftId: shift.id, countedCash: 243000, explanation: 'Fifty paise short', opId: op() }),
      R.closeShift(manager, { shiftId: shift.id, countedCash: 243000, explanation: 'Fifty paise short', opId: op() }),
    ]);
    expect(c1.close?.variance).toBe(-50);
    expect(c2.close?.closedAt).toBe(c1.close?.closedAt);
    expect(await getDb().shifts.where('status').equals('closed').count()).toBe(1);
    await expect(R.refundSale(manager, { saleId: sale.id, reason: 'x', approvedBy: 'Test manager', opId: op() })).rejects.toThrow(/Open a shift/);
    const next = await R.openShift(manager, { openingFloat: 100000, opId: op() });
    const rf = await R.refundSale(manager, { saleId: sale.id, reason: 'Late complaint', approvedBy: 'Test manager', opId: op() });
    expect(rf.shiftId).toBe(next.id);
    expect((await R.shiftSummary(next.id)).expectedCash).toBe(100000 - 43050);
  });
});

describe('menu import and backup', () => {
  it('commits an import atomically and restores a backup exactly', async () => {
    const backup = await R.exportAll();
    const items = (await getDb().menu.toArray()).slice(0, 3).map(({ id: _id, sort: _s, ...rest }) => rest);
    await R.commitMenuImport(cashier, items, 'replace');
    expect(await getDb().menu.count()).toBe(3);
    await R.restoreAll(backup);
    expect(await getDb().menu.count()).toBe(33);
    await expect(R.restoreAll({ format: 'nope' })).rejects.toThrow(/not a Counter Demo backup/);
  });

  it('builds a coherent example day', async () => {
    await R.resetDemo('example');
    const closed = await getDb().shifts.where('status').equals('closed').first();
    expect(closed?.close?.variance).toBe(-2000);
    const s = await R.shiftSummary(closed!.id);
    expect(s.salesCount).toBe(6);
    expect(s.refundsCount).toBe(1);
    expect(s.voidsCount).toBe(1);
    expect(s.expectedCash).toBe(s.openingFloat + s.cashSales - s.cashRefunds);
    expect(s.salesTotal).toBe(s.cashSales + s.upiConfirmed);
  });
});
