import { newId } from '../domain/ids';
import type { Ctx } from './repo';
import {
  addItem, applyDiscount, checkoutCash, closeShift, closeUpiAttempt, confirmUpi, newOrder, openShift, refundSale, sendToKitchen,
  simulateMerchantPayment, startUpi, voidOrder,
} from './repo';
import { getDb } from './db';

/**
 * "Example day": a closed shift from yesterday, built through the same functions the app uses, so every
 * total is coherent. All records are synthetic and marked demo.
 */
export async function seedExampleDay() {
  const db = getDb();
  const menu = await db.menu.toArray();
  const byName = (n: string) => {
    const it = menu.find((m) => m.name === n);
    if (!it) throw new Error(`seed item missing: ${n}`);
    return it;
  };
  const base = new Date();
  base.setUTCDate(base.getUTCDate() - 1);
  base.setUTCHours(3, 30, 0, 0); // 09:00 IST yesterday
  let minutes = 0;
  const cashier: Ctx = { actor: { role: 'cashier', name: 'Asha (demo cashier)' }, now: () => new Date(base.getTime() + minutes * 60_000) };
  const manager: Ctx = { actor: { role: 'manager', name: 'Rohan (demo manager)' }, now: cashier.now! };
  const tick = (m: number) => { minutes += m; };

  const shift = await openShift(manager, { openingFloat: 200000, opId: newId('op') });
  type L = [string, { variant?: string; mods?: string[]; note?: string; qty?: number }?];
  const ring = async (lines: L[], type: 'takeaway' | 'dine-in' = 'takeaway') => {
    const o = await newOrder(cashier, type);
    for (const [name, c] of lines) {
      const it = byName(name);
      await addItem(cashier, o.id, it.id, {
        ...(c?.variant ? { variantId: it.variants.find((v) => v.name === c.variant)?.id } : {}),
        modifierIds: (c?.mods ?? []).map((m) => it.modifiers.find((x) => x.name === m)?.id ?? ''),
        ...(c?.note ? { note: c.note } : {}), qty: c?.qty ?? 1,
      });
    }
    await sendToKitchen(cashier, o.id, newId('op'));
    return o.id;
  };
  const cash = async (orderId: string, tendered: number) => checkoutCash(cashier, { orderId, tendered, opId: newId('op') });

  // Mark the example kitchen tickets as served so they don't crowd today's queue.
  const serveAll = async () => {
    const t = await db.tickets.toArray();
    await db.tickets.bulkPut(t.map((x) => ({ ...x, status: 'ready' as const, statusAt: cashier.now!().toISOString() })));
  };

  tick(5); const a = await ring([['Chai', { qty: 2 }], ['Vada Pav', { qty: 2 }]]); tick(3); await cash(a, 20000);
  tick(20); const b = await ring([['Cappuccino', { variant: 'Large' }], ['Brownie', { mods: ['Ice cream'] }]], 'dine-in');
  tick(2); const tb = await startUpi(cashier, { orderId: b, opId: newId('op') });
  const recB = await simulateMerchantPayment(cashier, { tenderId: tb.id, amount: tb.amount, ref: 'SIMDEMO000101' });
  tick(1); await confirmUpi(cashier, { tenderId: tb.id, merchantRecordId: recB.id, opId: newId('op') });
  tick(35); const c = await ring([['Paneer Sandwich', { note: 'Cut in half' }], ['Cold Coffee', { mods: ['Less ice'] }]]); tick(4); await cash(c, 50000);
  tick(40); const d = await ring([['Pav Bhaji', { mods: ['Extra pav'] }], ['Masala Chai', { qty: 2 }], ['Fresh Lime Soda', { mods: ['Salted'] }]], 'dine-in');
  tick(1); await applyDiscount(manager, d, { kind: 'percent', value: 1000, reason: 'Regular customer, 10% goodwill (demo)', approvedBy: 'Rohan (demo manager)' });
  tick(5); const sd = await cash(d, 50000);
  tick(25); const e = await ring([['Masala Fries', { mods: ['Peri peri'] }], ['Iced Lemon Tea']]); tick(2);
  const te = await startUpi(cashier, { orderId: e, opId: newId('op') });
  tick(3); await closeUpiAttempt(cashier, { tenderId: te.id, reason: 'Customer paid cash instead', switchingToCash: true });
  await cash(e, 30000);
  tick(30); const f = await ring([['Veg Grilled Sandwich'], ['Filter Coffee']]); tick(1);
  await voidOrder(manager, { orderId: f, reason: 'Customer left before paying (demo)', approvedBy: 'Rohan (demo manager)', opId: newId('op') });
  tick(20); const g = await ring([['Misal Pav'], ['Chai']]); tick(2); await cash(g, 20000);
  tick(15); await refundSale(manager, { saleId: sd.sale.id, reason: 'Pav bhaji too spicy; full refund (demo)', approvedBy: 'Rohan (demo manager)', opId: newId('op') });
  await serveAll();
  // The issue raised by the cash fallback is checked and resolved before close.
  const issue = await db.issues.where('status').equals('open').first();
  if (issue) await db.issues.put({ ...issue, status: 'resolved', resolvedAt: cashier.now!().toISOString(), resolvedBy: 'Rohan (demo manager)', resolution: 'Checked merchant app: no UPI received (demo).' });
  tick(240);
  const { shiftSummary } = await import('./repo');
  const s = await shiftSummary(shift.id);
  await closeShift(manager, { shiftId: shift.id, countedCash: s.expectedCash - 2000, explanation: '₹20 short: change given twice to one customer (demo)', opId: newId('op') });
}
