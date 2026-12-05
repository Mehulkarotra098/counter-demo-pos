// Regression tests for the defects found in the December 2026 audit, written against the engine
// ("Sovereign Engine": src/domain + src/db/repo.ts) so no screen can bypass them.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { CounterDB, getDb, setDb } from '../db/db';
import * as R from '../db/repo';
import { toCsv } from '../domain/csv';
import { newId } from '../domain/ids';
import { formatINR, formatSignedINR } from '../domain/money';
import { searchMenu } from '../domain/search';

const cashier: R.Ctx = { actor: { role: 'cashier', name: 'Test cashier' } };
const manager: R.Ctx = { actor: { role: 'manager', name: 'Test manager' } };
const op = () => newId('op');
const item = async (name: string) => (await getDb().menu.toArray()).find((m) => m.name === name)!;
async function orderWith(...names: string[]) {
  const o = await R.newOrder(cashier);
  for (const n of names) await R.addItem(cashier, o.id, (await item(n)).id, {});
  return (await getDb().orders.get(o.id))!;
}

beforeEach(async () => {
  setDb(new CounterDB(`audit-${Math.random()}`));
  await R.ensureSetup();
  await R.openShift(manager, { openingFloat: 100000, opId: op() });
});

describe('approvals are enforced by the engine, not only the screen', () => {
  it('a cashier without the manager PIN cannot discount, void or refund; with it they can', async () => {
    const o = await orderWith('Chai');
    await expect(R.applyDiscount(cashier, o.id, { kind: 'percent', value: 1000, reason: 'Regular', approvedBy: 'X' })).rejects.toThrow(/PIN was not accepted/);
    await expect(R.applyDiscount(cashier, o.id, { kind: 'percent', value: 1000, reason: 'Regular', approvedBy: 'X' }, '0000')).rejects.toThrow(/PIN/);
    await R.applyDiscount(cashier, o.id, { kind: 'percent', value: 1000, reason: 'Regular', approvedBy: 'X' }, '2468');
    expect((await getDb().orders.get(o.id))!.discount?.value).toBe(1000);
    await expect(R.voidOrder(cashier, { orderId: o.id, reason: 'Left', approvedBy: 'X', opId: op() })).rejects.toThrow(/PIN/);
    const { sale } = await R.checkoutCash(cashier, { orderId: o.id, tendered: 5000, opId: op() });
    await expect(R.refundSale(cashier, { saleId: sale.id, reason: 'x', approvedBy: 'X', opId: op() })).rejects.toThrow(/PIN/);
    expect(await getDb().refunds.count()).toBe(0);
    await R.refundSale(cashier, { saleId: sale.id, reason: 'Wrong item', approvedBy: 'X', opId: op(), managerPin: '2468' });
    expect(await getDb().refunds.count()).toBe(1);
  });

  it('only a manager can close the shift', async () => {
    const shift = (await R.getOpenShift())!;
    await expect(R.closeShift(cashier, { shiftId: shift.id, countedCash: 100000, explanation: '', opId: op() })).rejects.toThrow(/Only a manager/);
    expect((await R.closeShift(manager, { shiftId: shift.id, countedCash: 100000, explanation: '', opId: op() })).status).toBe('closed');
  });
});

describe('pricing of open orders is explicit', () => {
  it('after a price change, a new add goes on its own line at today\'s price; the old line keeps its price', async () => {
    const o = await orderWith('Chai');
    const chai = await item('Chai');
    await R.updateItem(manager, chai.id, { price: 3500 });
    await R.addItem(cashier, o.id, chai.id, {});
    const lines = (await getDb().orders.get(o.id))!.lines;
    expect(lines.map((l) => [l.unitPrice, l.qty])).toEqual([[3000, 1], [3500, 1]]);
  });
  it('editing only the note keeps the line\'s price; changing the size re-prices it', async () => {
    const o = await orderWith('Cold Coffee');
    const cc = await item('Cold Coffee');
    await R.updateItem(manager, cc.id, { price: 17000 }); // first size: Regular ₹160 → ₹170
    const lineId = (await getDb().orders.get(o.id))!.lines[0]!.id;
    await R.editLine(cashier, o.id, lineId, cc.id, { variantId: cc.variants[0]!.id, note: 'No straw' });
    expect((await getDb().orders.get(o.id))!.lines[0]).toMatchObject({ unitPrice: 16000, note: 'No straw' });
    await R.editLine(cashier, o.id, lineId, cc.id, { variantId: cc.variants[1]!.id, note: 'No straw' });
    expect((await getDb().orders.get(o.id))!.lines[0]!.unitPrice).toBe(20000);
  });
});

describe('simulated provider status checks', () => {
  async function pending(...names: string[]) {
    const o = await orderWith(...names);
    return R.startUpi(cashier, { orderId: o.id, opId: op() });
  }
  const check = (tenderId: string, online = true) => R.checkPaymentStatus(cashier, { tenderId, online, opId: op() });

  it('pending, offline and no-answer checks keep the payment pending and count nothing', async () => {
    const t = await pending('Chai');
    expect(t.providerRef).toMatch(/^SIMQR-\d{6}$/);
    expect((await check(t.id)).result).toBe('pending');
    expect((await check(t.id, false)).result).toBe('unreachable');
    await R.simulateProviderEvent(cashier, { tenderId: t.id, event: 'no_answer' });
    const r = await check(t.id);
    expect(r.result).toBe('no_answer');
    expect(r.message).toMatch(/still pending/i);
    expect(r.tender.checks).toBe(3);
    expect(await getDb().sales.count()).toBe(0);
    const s = await R.shiftSummary(t.shiftId);
    expect([s.salesTotal, s.pendingUpiValue]).toEqual([0, 3150]);
  });

  it('a success with the exact amount completes one provider-verified sale; checking again or twice at once changes nothing', async () => {
    const t = await pending('Chai');
    await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: t.amount });
    const [a, b] = await Promise.all([check(t.id), check(t.id)]);
    expect([a.result, b.result]).toEqual(['confirmed', 'confirmed']);
    expect(a.sale!.id).toBe(b.sale!.id);
    expect((await check(t.id)).sale!.id).toBe(a.sale!.id);
    expect(await getDb().sales.count()).toBe(1);
    expect((await getDb().tenders.get(t.id))!.verifiedBy).toBe('provider_status');
  });

  it('a duplicate notification for the same transaction is applied once and raises no false alarm', async () => {
    const t = await pending('Chai');
    await R.simulateProviderEvent(cashier, { tenderId: t.id, event: 'duplicate_success' });
    expect(await getDb().merchant.count()).toBe(1);
    expect((await check(t.id)).result).toBe('confirmed');
    expect(await getDb().sales.count()).toBe(1);
    expect(await getDb().issues.count()).toBe(0);
    expect((await getDb().audit.toArray()).some((x) => x.action === 'simulator.duplicate_notification_ignored')).toBe(true);
  });

  it('failure and expiry close the attempt, unlock the order and allow a new attempt', async () => {
    const t = await pending('Chai');
    await R.simulateProviderEvent(cashier, { tenderId: t.id, event: 'failure' });
    expect((await check(t.id)).result).toBe('failed');
    expect((await getDb().orders.get(t.orderId))!.status).toBe('draft');
    const t2 = await R.startUpi(cashier, { orderId: t.orderId, opId: op() });
    expect(t2.id).not.toBe(t.id);
    await R.simulateProviderEvent(cashier, { tenderId: t2.id, event: 'expired' });
    expect((await check(t2.id)).result).toBe('expired');
    expect(await getDb().sales.count()).toBe(0);
  });

  it('a wrong amount is never confirmed and is flagged once', async () => {
    const t = await pending('Chai');
    await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: t.amount - 50 });
    expect((await check(t.id)).result).toBe('amount_mismatch');
    expect((await check(t.id)).result).toBe('amount_mismatch');
    expect(await getDb().sales.count()).toBe(0);
    expect(await getDb().issues.where('kind').equals('amount_mismatch').count()).toBe(1);
  });

  it('a late success after the attempt failed is flagged, not turned into a sale', async () => {
    const t = await pending('Chai');
    await R.simulateProviderEvent(cashier, { tenderId: t.id, event: 'failure' });
    await check(t.id);
    await R.simulateMerchantPayment(cashier, { tenderId: t.id, amount: t.amount });
    expect(await getDb().sales.count()).toBe(0);
    expect(await getDb().issues.where('kind').equals('late_payment').count()).toBe(1);
  });

  it('an order waiting for UPI can be held so the counter serves the next customer; the attempt stays pending', async () => {
    const t = await pending('Chai');
    await R.holdOrder(cashier, t.orderId);
    expect((await getDb().orders.get(t.orderId))!).toMatchObject({ held: true, status: 'awaiting_payment' });
    expect((await getDb().tenders.get(t.id))!.status).toBe('pending');
    expect((await R.ensureActiveOrder(cashier))!.id).not.toBe(t.orderId);
  });
});

describe('shift fixture from the audit brief', () => {
  it('₹1,000 float, ₹430.50 cash sale refunded, ₹105 UPI confirmed, ₹210 pending, ₹990 counted', async () => {
    const shift = (await R.getOpenShift())!;
    const o1 = await R.newOrder(cashier);
    const chai = await item('Chai'); const cc = await item('Cold Coffee'); const ps = await item('Paneer Sandwich');
    await R.addItem(cashier, o1.id, chai.id, { qty: 2 });
    await R.addItem(cashier, o1.id, cc.id, { modifierIds: [cc.modifiers.find((m) => m.name === 'Less ice')!.id] });
    await R.addItem(cashier, o1.id, ps.id, { note: 'Cut in half' });
    const { sale } = await R.checkoutCash(cashier, { orderId: o1.id, tendered: 43050, opId: op() });
    const t105 = await R.startUpi(cashier, { orderId: (await orderWith('Chai', 'Masala Chaas')).id, opId: op() });
    await R.simulateMerchantPayment(cashier, { tenderId: t105.id, amount: t105.amount });
    await R.checkPaymentStatus(cashier, { tenderId: t105.id, online: true, opId: op() });
    await R.refundSale(manager, { saleId: sale.id, reason: 'Changed mind', approvedBy: 'Test manager', opId: op() });
    const t210 = await R.startUpi(cashier, { orderId: (await orderWith('Masala Fries', 'Poha')).id, opId: op() });
    expect([t105.amount, t210.amount]).toEqual([10500, 21000]);
    const s = await R.shiftSummary(shift.id);
    expect([s.expectedCash, s.netSales, s.upiConfirmed, s.pendingUpiValue]).toEqual([100000, 10500, 10500, 21000]);
    expect(formatSignedINR(99000 - s.expectedCash)).toBe('−₹1,000.00'.replace('1,000', '10'));
    await R.saveSettings({ pendingBlocksClose: true });
    await expect(R.closeShift(manager, { shiftId: shift.id, countedCash: 99000, explanation: '₹10 short', opId: op() })).rejects.toThrow(/blocked by the outlet's policy/);
    expect((await R.shiftSummary(shift.id)).expectedCash).toBe(100000);
    await R.saveSettings({ pendingBlocksClose: false });
    await expect(R.closeShift(manager, { shiftId: shift.id, countedCash: 99000, explanation: '', opId: op() })).rejects.toThrow(/Explain/);
    const closed = await R.closeShift(manager, { shiftId: shift.id, countedCash: 99000, explanation: '₹10 short, recounted', opId: op() });
    expect([closed.close!.variance, closed.close!.netSales, closed.close!.openIssues]).toEqual([-1000, 10500, 1]);
  });
});

describe('exports, search and formatting found in the audit', () => {
  it('negative amounts stay numbers in CSV while formula-like text is still escaped', () => {
    const csv = toCsv(['Field', 'Value'], [['Variance', '-10.00'], ['Note', '-cmd'], ['Note', '=SUM(A1)']], [1]);
    expect(csv).toContain('Variance,-10.00');
    expect(csv).toContain("Note,'-cmd");
    expect(csv).toContain("Note,'=SUM(A1)");
  });
  it('finds Devanagari names and aliases', async () => {
    const menu = [...(await getDb().menu.toArray()), { ...(await item('Chai')), id: 'x', name: 'मसाला चाय (Masala Chai)', aliases: ['मसाला'] }];
    expect(searchMenu(menu, 'मसाला')[0]?.item.name).toBe('मसाला चाय (Masala Chai)');
    expect(searchMenu(menu, 'café')).toBeDefined();
  });
  it('negative rupees use a real minus sign', () => {
    expect(formatINR(-1000)).toBe('−₹10.00');
    expect(formatSignedINR(1000)).toBe('+₹10.00');
    expect(formatSignedINR(0)).toBe('₹0.00');
  });
});

describe('engine boundary', () => {
  it('the engine (src/domain, src/db) never imports React or UI code', () => {
    const dirs = ['src/domain', 'src/db'];
    const offenders = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => join(d, f)))
      .filter((f) => /from ['"](react|react-dom|dexie-react-hooks)['"]|from ['"]\.\.\/ui\//.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
