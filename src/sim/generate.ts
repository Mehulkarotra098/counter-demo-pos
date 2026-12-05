import { getDb } from '../db/db';
import {
  addItem, applyDiscount, checkoutCash, closeShift, closeUpiAttempt, confirmUpi, getActiveOrderId, getOpenShift, newOrder,
  openShift, refundSale, resolveIssue, sendToKitchen, setTicketStatus, shiftSummary, simulateMerchantPayment, startUpi, voidOrder,
  type Ctx,
} from '../db/repo';
import { businessDate } from '../domain/businessDate';
import { newId } from '../domain/ids';
import type { Outlet, SimProfile } from '../domain/outlets';
import { DEMO_TAX, orderTotals } from '../domain/tax';
import type { MenuItem, OrderType } from '../domain/types';
import { Rng, hashSeed } from './rng';

/**
 * The demo generator: a believable trading day at one restaurant, played through the real engine.
 *
 * Every order goes through the same functions the register uses (new order, add items, send to kitchen, take
 * cash or UPI, discounts with a manager, voids, refunds, the shift close with a cash count), with the engine's
 * clock set to the moment it happens. So every total, receipt number, kitchen ticket and cash variance in the
 * history is exactly what the app itself would have recorded. Nothing is written around the engine.
 *
 * A day is planned from a seed (restaurant + date), so the same day always comes out the same, and a day can be
 * played in pieces: up to "now" at first, then on from where it stopped the next time someone looks.
 *
 * All data is synthetic and marked demo, like everything else in Counter Demo.
 */

export const SIM_META_KEY = 'sim';
export interface SimState {
  /** Everything up to this moment (ms) has been played. */
  clock: number;
  /** Business date of the day being played, and that day's planned orders already rung (plan index → order id). */
  date: string;
  orders: Record<number, string>;
  sales: Record<number, string>;
}

interface PlannedLine { itemId: string; variantId?: string; modifierIds: string[]; qty: number; note?: string }
interface PlannedOrder {
  idx: number;
  at: number;
  type: OrderType;
  cashier: string;
  lines: PlannedLine[];
  pay: 'cash' | 'upi' | 'upi_then_cash';
  /** Cash: pay exact, or hand over the next round note. */
  exact: boolean;
  discount?: { kind: 'percent' | 'fixed'; value: number; reason: string };
  voidReason?: string;
  refund?: { afterMin: number; reason: string };
  prepStartMin: number;
  prepMin: number;
}
type Ev =
  | { at: number; kind: 'open' }
  | { at: number; kind: 'order' | 'prep' | 'ready' | 'refund' | 'resolve'; idx: number }
  | { at: number; kind: 'close' };

const KIND_ORDER: Record<Ev['kind'], number> = { open: 0, order: 1, prep: 2, ready: 3, resolve: 4, refund: 5, close: 6 };
/**
 * Everything about one order (items, kitchen, payment) is stamped within this long after it starts, so the
 * order is played once that moment has passed: nothing the generator writes is ever dated in the future.
 */
const ORDER_SPAN_MS = 150_000;

// ---------- dates in IST ----------
const IST_MS = 330 * 60_000;
export function istAt(date: string, hour: number, minute = 0): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!, hour, minute) - IST_MS;
}
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10);
}
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 Sunday
const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

const DISCOUNT_REASONS = ['Regular customer, 10% (demo)', 'Staff meal (demo)', 'Birthday treat (demo)', 'Late order, goodwill (demo)', 'Corporate tie-up (demo)'];
const VOID_REASONS = ['Customer left before paying (demo)', 'Order entered twice (demo)', 'Wrong outlet order (demo)'];
const REFUND_REASONS = ['Dish too spicy, full refund (demo)', 'Wrong item served (demo)', 'Long wait, customer left (demo)', 'Found hair in food, refunded (demo)'];
const NOTES = ['Less spicy', 'Pack separately', 'No onion', 'Extra hot', 'Jain, no garlic', 'Quick please'];
const SHORT_REASONS = ['Change given twice to one customer (demo)', 'Small coins short in the drawer (demo)', 'A note counted twice at open (demo)'];
const OVER_REASONS = ['Customer left change behind (demo)', 'Tip put in the drawer (demo)'];

/** How many orders a day brings: weekly rhythm, a slow seasonal wave, busy event days and quiet rainy days. */
function ordersFor(sim: SimProfile, date: string, rng: Rng): { n: number; mood: 'normal' | 'busy' | 'quiet' } {
  const wd = weekday(date);
  const weekend = wd === 0 || wd === 6;
  const base = weekend ? sim.ordersWeekend : sim.ordersWeekday * ([1, 0.9, 0.92, 0.95, 0.97, 1.08, 1][wd] ?? 1);
  const wave = 1 + 0.1 * Math.sin((2 * Math.PI * dayNumber(date)) / 97) + 0.05 * Math.sin((2 * Math.PI * dayNumber(date)) / 23);
  const day = new Rng(hashSeed(sim.seed, date, 'mood'));
  const r = day.next();
  const mood = r < 0.07 ? 'busy' : r < 0.13 ? 'quiet' : 'normal';
  const moodF = mood === 'busy' ? 1.3 : mood === 'quiet' ? 0.72 : 1;
  return { n: Math.max(8, Math.round(base * wave * moodF * (0.92 + rng.next() * 0.16))), mood };
}

/** The day's plan: every order and what happens to it, decided up front from the seed. */
export function planDay(outlet: Outlet, menu: MenuItem[], date: string) {
  const sim = outlet.sim!;
  const rng = new Rng(hashSeed(sim.seed, date));
  const { n } = ordersFor(sim, date, rng);
  const items = menu.filter((m) => m.available).sort((a, b) => a.sort - b.sort);
  // Popularity is a stable trait of each dish (same every day), favourites sell more.
  const weights = items.map((m) => (m.favorite ? 3.2 : 1) * (0.5 + new Rng(hashSeed(sim.seed, m.name)).next()));
  const hours: number[] = [];
  const hourW: number[] = [];
  for (let h = sim.open; h < sim.close; h++) { hours.push(h); hourW.push(sim.peaks[h] ?? 0.15); }

  const times = Array.from({ length: n }, () => {
    const h = hours[rng.weighted(hourW)]!;
    return istAt(date, h, 0) + Math.floor(rng.next() * 3600_000);
  }).sort((a, b) => a - b);

  const orders: PlannedOrder[] = times.map((at, idx) => {
    const lineCount = Math.min(sim.maxLines, 1 + rng.weighted([45, 35, 15, 5]));
    const lines: PlannedLine[] = [];
    const used = new Set<string>();
    for (let i = 0; i < lineCount && items.length; i++) {
      const it = items[rng.weighted(weights)]!;
      if (used.has(it.id)) continue;
      used.add(it.id);
      const variant = it.variants.length ? (rng.chance(0.6) ? it.variants[0] : rng.pick(it.variants)) : undefined;
      const mods = it.modifiers.length && rng.chance(0.2) ? [rng.pick(it.modifiers).id] : [];
      lines.push({
        itemId: it.id, ...(variant ? { variantId: variant.id } : {}), modifierIds: mods,
        qty: 1 + rng.weighted([75, 20, 5]), ...(rng.chance(0.03) ? { note: rng.pick(NOTES) } : {}),
      });
    }
    const r = rng.next();
    const voided = r < 0.012;
    const payRoll = rng.next();
    const pay: PlannedOrder['pay'] = payRoll < 0.015 ? 'upi_then_cash' : payRoll < 0.015 + sim.upiShare ? 'upi' : 'cash';
    return {
      idx, at, lines,
      type: rng.chance(sim.dineInShare) ? 'dine-in' : 'takeaway',
      cashier: sim.cashiers[rng.weighted(sim.cashiers.map((_, i) => (i === 0 ? 1.4 : 1)))]!,
      pay,
      exact: rng.chance(0.35),
      ...(rng.chance(0.03) ? { discount: rng.chance(0.7) ? { kind: 'percent' as const, value: 1000, reason: rng.pick(DISCOUNT_REASONS) } : { kind: 'fixed' as const, value: rng.pick([2000, 3000, 5000]), reason: rng.pick(DISCOUNT_REASONS) } } : {}),
      ...(voided ? { voidReason: rng.pick(VOID_REASONS) } : {}),
      ...(rng.chance(0.024) && !voided && pay !== 'upi' ? { refund: { afterMin: rng.int(15, 70), reason: rng.pick(REFUND_REASONS) } } : {}),
      prepStartMin: rng.int(1, 3),
      prepMin: rng.int(sim.prepMinutes[0], sim.prepMinutes[1]) + (rng.chance(0.08) ? rng.int(6, 14) : 0),
    };
  });

  const openAt = istAt(date, sim.open, 0) - 15 * 60_000;
  const closeAt = istAt(date, sim.close, 0) + 25 * 60_000;
  const v = rng.next();
  const variance = v < 0.65 ? 0 : v < 0.9 ? -rng.int(1, 30) * 1000 : rng.int(1, 10) * 1000;
  const varianceReason = variance < 0 ? rng.pick(SHORT_REASONS) : variance > 0 ? rng.pick(OVER_REASONS) : '';

  const events: Ev[] = [{ at: openAt, kind: 'open' }, { at: closeAt, kind: 'close' }];
  for (const o of orders) {
    const done = o.at + ORDER_SPAN_MS;
    events.push({ at: done, kind: 'order', idx: o.idx });
    if (o.voidReason) continue;
    events.push({ at: Math.min(closeAt - 60_000, Math.max(done + 20_000, o.at + o.prepStartMin * 60_000)), kind: 'prep', idx: o.idx });
    events.push({ at: Math.min(closeAt - 30_000, Math.max(done + 60_000, o.at + o.prepMin * 60_000)), kind: 'ready', idx: o.idx });
    if (o.refund) events.push({ at: Math.min(closeAt - 90_000, o.at + o.refund.afterMin * 60_000), kind: 'refund', idx: o.idx });
    if (o.pay === 'upi_then_cash') events.push({ at: Math.min(closeAt - 120_000, o.at + 12 * 60_000), kind: 'resolve', idx: o.idx });
  }
  events.sort((a, b) => a.at - b.at || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  // Every step gets its own instant. The player resumes after the last instant it played, so two steps sharing one
  // (a 12-minute cook and the 12-minute UPI check, say) would otherwise lose the second.
  for (let i = 1; i < events.length; i++) if (events[i]!.at <= events[i - 1]!.at) events[i]!.at = events[i - 1]!.at + 1;
  return { date, orders, events, openAt, closeAt, float: sim.float * 100, variance, varianceReason, manager: sim.managers[0]! };
}
export type DayPlan = ReturnType<typeof planDay>;

const ctxOf = (role: 'cashier' | 'manager', name: string, at: number): Ctx => ({ actor: { role, name }, now: () => new Date(at) });

/** Rounds a bill up to the note a customer would hand over. */
function tenderFor(total: number, exact: boolean): number {
  if (exact) return total;
  for (const step of [5000, 10000, 50000, 100000, 200000]) {
    const up = Math.ceil(total / step) * step;
    if (up > total) return up;
  }
  return Math.ceil(total / 200000) * 200000;
}

async function playOrder(plan: DayPlan, o: PlannedOrder, st: SimState) {
  const db = getDb();
  const keepActive = await getActiveOrderId();
  if (!(await getOpenShift())) await openShift(ctxOf('manager', plan.manager, o.at - 60_000), { openingFloat: plan.float, opId: newId('op') });
  const c = (dt = 0) => ctxOf('cashier', o.cashier, o.at + dt);
  const order = await newOrder(c(), o.type);
  let n = 0;
  for (const l of o.lines) {
    try {
      await addItem(c(8000 * ++n), order.id, l.itemId, { ...(l.variantId ? { variantId: l.variantId } : {}), modifierIds: l.modifierIds, qty: l.qty, ...(l.note ? { note: l.note } : {}) });
    } catch { /* sold out or removed from the menu since: the customer picks something else (skipped) */ }
  }
  const t0 = 8000 * (n + 1);
  let current = await db.orders.get(order.id);
  if (!current || !current.lines.some((l) => l.qty > 0)) { await restoreActive(keepActive); return; }
  if (o.discount) await applyDiscount(ctxOf('manager', plan.manager, o.at + t0), order.id, { ...o.discount, approvedBy: plan.manager });
  await sendToKitchen(c(t0 + 5000), order.id, newId('op'));
  st.orders[o.idx] = order.id;
  if (o.voidReason) {
    await voidOrder(ctxOf('manager', plan.manager, o.at + t0 + 60_000), { orderId: order.id, reason: o.voidReason, approvedBy: plan.manager, opId: newId('op') });
    await restoreActive(keepActive);
    return;
  }
  current = (await db.orders.get(order.id))!;
  const total = orderTotals(current.lines.filter((l) => l.qty > 0), DEMO_TAX, current.discount).total;
  const payAt = t0 + 40_000;
  let saleId: string;
  if (o.pay === 'upi') {
    const t = await startUpi(c(payAt), { orderId: order.id, opId: newId('op') });
    const rec = await simulateMerchantPayment(c(payAt + 20_000), { tenderId: t.id, amount: t.amount });
    saleId = (await confirmUpi(c(payAt + 25_000), { tenderId: t.id, merchantRecordId: rec.id, opId: newId('op') })).sale.id;
  } else {
    if (o.pay === 'upi_then_cash') {
      const t = await startUpi(c(payAt), { orderId: order.id, opId: newId('op') });
      await closeUpiAttempt(c(payAt + 50_000), { tenderId: t.id, reason: 'Customer paid cash instead (demo)', switchingToCash: true });
    }
    saleId = (await checkoutCash(c(payAt + 60_000), { orderId: order.id, tendered: tenderFor(total, o.exact), opId: newId('op') })).sale.id;
  }
  st.sales[o.idx] = saleId;
  await restoreActive(keepActive);
}

/** The register's on-screen cart belongs to the person using it: the generator never takes it over. */
async function restoreActive(id: string | null) {
  if ((await getActiveOrderId()) !== id) await getDb().meta.put({ key: 'activeOrderId', value: id });
}

async function ticketsTo(orderId: string | undefined, status: 'preparing' | 'ready', at: number, who: string) {
  if (!orderId) return;
  const tickets = await getDb().tickets.where('orderId').equals(orderId).toArray();
  for (const t of tickets) {
    if (t.status === 'ready' || (status === 'preparing' && t.status === 'preparing')) continue;
    await setTicketStatus(ctxOf('cashier', who, at), t.id, status);
  }
}

async function playEvent(plan: DayPlan, ev: Ev, st: SimState) {
  const o = 'idx' in ev ? plan.orders[ev.idx]! : undefined;
  switch (ev.kind) {
    case 'open':
      if (!(await getOpenShift())) await openShift(ctxOf('manager', plan.manager, ev.at), { openingFloat: plan.float, opId: newId('op') });
      return;
    case 'order':
      return playOrder(plan, o!, st);
    case 'prep':
      return ticketsTo(st.orders[ev.idx], 'preparing', ev.at, 'Kitchen');
    case 'ready':
      return ticketsTo(st.orders[ev.idx], 'ready', ev.at, 'Kitchen');
    case 'refund': {
      const saleId = st.sales[ev.idx];
      if (saleId) await refundSale(ctxOf('manager', plan.manager, ev.at), { saleId, reason: o!.refund!.reason, approvedBy: plan.manager, opId: newId('op') });
      return;
    }
    case 'resolve': {
      const orderId = st.orders[ev.idx];
      if (!orderId) return;
      const open = await getDb().issues.where('orderId').equals(orderId).filter((i) => i.status === 'open').toArray();
      for (const i of open) await resolveIssue(ctxOf('manager', plan.manager, ev.at), i.id, 'Checked the merchant app: no UPI arrived for this order (demo).');
      return;
    }
    case 'close': {
      const shift = await getOpenShift();
      if (!shift) return;
      // Anything still on the pass is handed over before the count.
      for (const t of await getDb().tickets.where('status').anyOf(['new', 'preparing']).toArray()) await setTicketStatus(ctxOf('cashier', 'Kitchen', ev.at - 60_000), t.id, 'ready');
      const s = await shiftSummary(shift.id);
      await closeShift(ctxOf('manager', plan.manager, ev.at), {
        shiftId: shift.id, countedCash: Math.max(0, s.expectedCash + plan.variance), explanation: plan.variance ? plan.varianceReason : '', opId: newId('op'),
      });
    }
  }
}

export interface SimRun {
  /** Play from this moment (ms) when the restaurant has never been simulated. */
  from: number;
  /** Play up to this moment (ms), usually now. */
  to: number;
  /** Stop after this many events (the rest is played next time). */
  maxEvents?: number;
  /** Called after each shift close, so a long history can be moved out of memory day by day. */
  onDayClosed?: (date: string) => Promise<void> | void;
}

/**
 * Plays the restaurant's days from where it last stopped up to `to`, through the engine on whatever database is
 * current (memory for building history, Postgres for keeping today live). Returns how many events were played.
 */
export async function simulate(outlet: Outlet, run: SimRun): Promise<{ events: number; clock: number }> {
  if (!outlet.sim) return { events: 0, clock: run.to };
  const db = getDb();
  const saved = (await db.meta.get(SIM_META_KEY))?.value as SimState | undefined;
  const st: SimState = saved ?? { clock: run.from, date: businessDate(new Date(run.from)), orders: {}, sales: {} };
  const menu = await db.menu.toArray();
  let played = 0;
  let limited = false;
  let date = businessDate(new Date(st.clock));
  const lastDate = businessDate(new Date(run.to));
  outer: while (date <= lastDate) {
    if (st.date !== date) { st.date = date; st.orders = {}; st.sales = {}; }
    const plan = planDay(outlet, menu, date);
    for (const ev of plan.events) {
      if (ev.at <= st.clock) continue;
      if (ev.at > run.to) break outer;
      if (run.maxEvents !== undefined && played >= run.maxEvents) { limited = true; break outer; }
      try {
        await playEvent(plan, ev, st);
      } catch (e) {
        // One odd moment (an item the user just marked sold out, a shift someone else closed) must not stop the
        // day. The engine already refused it cleanly; the generator moves on.
        if (!(e instanceof Error)) throw e;
      }
      st.clock = ev.at;
      played++;
      if (ev.kind === 'close') await run.onDayClosed?.(date);
    }
    st.clock = Math.max(st.clock, Math.min(run.to, istAt(addDays(date, 1), 4) - 1));
    date = addDays(date, 1);
  }
  // Nothing else was due before `to`, so the next run starts from there.
  if (!limited) st.clock = Math.max(st.clock, run.to);
  await db.meta.put({ key: SIM_META_KEY, value: st });
  return { events: played, clock: st.clock };
}
