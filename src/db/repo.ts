/**
 * The engine: every rule about orders, the kitchen, payment, refunds and the shift close. On the server it runs
 * against Neon Postgres (src/server/pgdb.ts), one request = one all-or-nothing transaction. In the browser only its
 * read helpers run, against the live mirror; writes go to the server through src/client/api.ts.
 */
import { businessDate, formatTime } from '../domain/businessDate';
import { DEMO_MANAGER_PIN } from '../domain/demo';
import { guessMapping, parseCsv, previewMenuImport } from '../domain/csv';
import { newId, payloadHash } from '../domain/ids';
import { kitchenDelta } from '../domain/kitchen';
import { formatINR, type Paise } from '../domain/money';
import { addLine, assertEditable, liveLines, replaceLine, setNote, setQty, type AddChoice } from '../domain/order';
import { DEMO_TAX, orderTotals, saleLines } from '../domain/tax';
import type {
  Actor, AuditEvent, Discount, Issue, KitchenTicket, MenuItem, MerchantRecord, Order, OrderType, PrintRequest, Refund, Sale, Shift,
  ShiftCloseSnapshot, ShiftSummary, StatusCheckResult, Station, Tender, TicketStatus,
} from '../domain/types';
import { outletDisplayName } from '../domain/outlets';
import { getDb, getOutlet, LEDGER_TABLES } from './db';

export interface Ctx {
  actor: Actor;
  now?: () => Date;
}
const nowOf = (ctx: Ctx) => (ctx.now ? ctx.now() : new Date());

export class OpReusedError extends Error {
  constructor() { super('This operation ID was already used for a different request. Nothing was saved.'); }
}
export class DomainError extends Error {}

export interface Register { registerId: string; label: string; outletId: string; outletName: string; createdAt: string }
export interface Settings {
  receiptWidth: 58 | 80; density: 'compact' | 'roomy'; images: boolean; cutoffHour: number; guideDismissed: boolean;
  /** Shift-close policy: when true, a pending digital payment blocks closing until it is confirmed or closed. */
  pendingBlocksClose: boolean;
}
export const DEFAULT_SETTINGS: Settings = { receiptWidth: 80, density: 'roomy', images: true, cutoffHour: 4, guideDismissed: false, pendingBlocksClose: false };

/**
 * Manager approval, checked here in the engine so no screen can skip it. A manager approves as themselves;
 * anyone else needs the (demo) manager PIN. This runs on the server, but roles are still a simulation: there are no
 * accounts yet, so the role is whatever the device says it is.
 */
function requireApproval(ctx: Ctx, managerPin: string | undefined) {
  if (ctx.actor.role === 'manager') return;
  if (managerPin !== DEMO_MANAGER_PIN) throw new DomainError('Manager approval needed: the PIN was not accepted.');
}

const ALL = () => LEDGER_TABLES.map((t) => getDb().table(t));

// ---------- meta helpers ----------
async function metaGet<T>(key: string, fallback: T): Promise<T> {
  const row = await getDb().meta.get(key);
  return row ? (row.value as T) : fallback;
}
async function metaSet(key: string, value: unknown) {
  await getDb().meta.put({ key, value });
}
async function nextSeq(key: string): Promise<number> {
  const n = (await metaGet<number>(key, 0)) + 1;
  await metaSet(key, n);
  return n;
}

async function audit(ctx: Ctx, e: Omit<AuditEvent, 'id' | 'at' | 'actor' | 'role'>) {
  await getDb().audit.add({ id: newId('au'), at: nowOf(ctx).toISOString(), actor: ctx.actor.name, role: ctx.actor.role, ...e });
}

/**
 * Idempotency guard, used inside a transaction. A repeated call with the same opId and payload returns
 * the saved result ID; the same opId with a different payload is rejected.
 */
async function priorOp(kind: string, opId: string, payload: unknown): Promise<string | null> {
  const db = getDb();
  const existing = await db.ops.get(opId);
  if (!existing) return null;
  if (existing.kind !== kind || existing.payloadHash !== payloadHash(payload)) throw new OpReusedError();
  return existing.resultId;
}
async function recordOp(ctx: Ctx, kind: string, opId: string, payload: unknown, resultId: string) {
  await getDb().ops.add({ opId, kind, payloadHash: payloadHash(payload), resultId, at: nowOf(ctx).toISOString() });
}

// ---------- setup ----------
export async function ensureSetup(): Promise<Register> {
  const db = getDb();
  return db.transaction('rw', db.meta, db.menu, async () => {
    let reg = await metaGet<Register | null>('register', null);
    if (!reg) {
      const outlet = getOutlet();
      reg = { registerId: newId('reg'), label: outlet.registerLabel, outletId: outlet.outletId, outletName: outletDisplayName(outlet), createdAt: new Date().toISOString() };
      await metaSet('register', reg);
      await metaSet('settings', DEFAULT_SETTINGS);
    }
    if ((await db.menu.count()) === 0 && !(await metaGet('menuCleared', false))) await seedMenuFromCsv(getOutlet().menuCsv);
    return reg;
  });
}

async function seedMenuFromCsv(csv: string) {
  const rows = parseCsv(csv);
  const [header, ...body] = rows;
  const preview = previewMenuImport(body, guessMapping(header ?? []));
  if (preview.errors.length || preview.missingRequired.length) throw new Error('Sample menu failed validation');
  await getDb().menu.bulkAdd(preview.items.map((it, i) => ({ ...it, id: `item_${String(i + 1).padStart(3, '0')}`, sort: i })));
}

export const getRegister = () => metaGet<Register | null>('register', null);
export const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await metaGet<Partial<Settings>>('settings', {})) });
export async function saveSettings(patch: Partial<Settings>) {
  const s = await getSettings();
  await metaSet('settings', { ...s, ...patch });
}

// ---------- shifts ----------
export async function getOpenShift(): Promise<Shift | undefined> {
  return getDb().shifts.where('status').equals('open').first();
}

export async function openShift(ctx: Ctx, input: { openingFloat: Paise; opId: string }): Promise<Shift> {
  const db = getDb();
  return db.transaction('rw', [db.shifts, db.meta, db.audit, db.ops], async () => {
    const prior = await priorOp('openShift', input.opId, { f: input.openingFloat });
    if (prior) return (await db.shifts.get(prior))!;
    const open = await getOpenShift();
    if (open) return open;
    if (!Number.isSafeInteger(input.openingFloat) || input.openingFloat < 0) throw new DomainError('Opening float must be zero or more.');
    const reg = await getRegister();
    const settings = await getSettings();
    const at = nowOf(ctx);
    const shift: Shift = {
      id: newId('sh'), registerId: reg?.registerId ?? 'unknown', outletId: reg?.outletId ?? 'outlet_demo', status: 'open',
      openingFloat: input.openingFloat, openedAt: at.toISOString(), openedBy: ctx.actor.name, businessDate: businessDate(at, settings.cutoffHour),
    };
    await db.shifts.add(shift);
    await recordOp(ctx, 'openShift', input.opId, { f: input.openingFloat }, shift.id);
    await audit(ctx, { action: 'shift.open', entity: 'shift', entityId: shift.id, detail: `Opening float ${formatINR(input.openingFloat)}` });
    return shift;
  });
}

// ---------- orders ----------
export async function getActiveOrderId() {
  return metaGet<string | null>('activeOrderId', null);
}

export async function newOrder(ctx: Ctx, type: OrderType = 'takeaway'): Promise<Order> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.shifts, db.meta, db.audit], async () => {
    const shift = await getOpenShift();
    if (!shift) throw new DomainError('Open a shift first.');
    const reg = await getRegister();
    const at = nowOf(ctx).toISOString();
    const order: Order = {
      id: newId('ord'), registerId: reg?.registerId ?? 'unknown', shiftId: shift.id, status: 'draft', type, tableLabel: '',
      lines: [], held: false, createdAt: at, updatedAt: at, createdBy: ctx.actor.name,
    };
    await db.orders.add(order);
    await metaSet('activeOrderId', order.id);
    return order;
  });
}

/** The cart on screen. Created on demand and restored after a reload. */
export async function ensureActiveOrder(ctx: Ctx): Promise<Order | null> {
  const db = getDb();
  const id = await getActiveOrderId();
  if (id) {
    const o = await db.orders.get(id);
    if (o && !o.held && (o.status === 'draft' || o.status === 'sent' || o.status === 'awaiting_payment')) return o;
  }
  if (!(await getOpenShift())) return null;
  return newOrder(ctx);
}

async function mutateOrder(ctx: Ctx, orderId: string, fn: (o: Order, nowIso: string) => Order): Promise<Order> {
  const db = getDb();
  return db.transaction('rw', db.orders, async () => {
    const o = await db.orders.get(orderId);
    if (!o) throw new DomainError('Order not found.');
    const next = fn(o, nowOf(ctx).toISOString());
    await db.orders.put(next);
    return next;
  });
}

export async function addItem(ctx: Ctx, orderId: string, itemId: string, choice: AddChoice) {
  const item = await getDb().menu.get(itemId);
  if (!item) throw new DomainError('That item is no longer on the menu.');
  return mutateOrder(ctx, orderId, (o, now) => addLine(o, item, choice, now));
}
export async function editLine(ctx: Ctx, orderId: string, lineId: string, itemId: string, choice: AddChoice) {
  const item = await getDb().menu.get(itemId);
  if (!item) throw new DomainError('That item is no longer on the menu.');
  return mutateOrder(ctx, orderId, (o, now) => replaceLine(o, lineId, item, choice, now));
}
export const changeQty = (ctx: Ctx, orderId: string, lineId: string, qty: number) => mutateOrder(ctx, orderId, (o, now) => setQty(o, lineId, qty, now));
export const changeNote = (ctx: Ctx, orderId: string, lineId: string, note: string) => mutateOrder(ctx, orderId, (o, now) => setNote(o, lineId, note, now));
export const setOrderType = (ctx: Ctx, orderId: string, type: OrderType, tableLabel = '') =>
  mutateOrder(ctx, orderId, (o, now) => { assertEditable(o); return { ...o, type, tableLabel: type === 'dine-in' ? tableLabel.trim().slice(0, 12) : '', updatedAt: now }; });

export async function holdOrder(ctx: Ctx, orderId: string) {
  const db = getDb();
  await db.transaction('rw', [db.orders, db.meta, db.audit], async () => {
    const o = await db.orders.get(orderId);
    if (!o) return;
    // An order waiting for a UPI payment can be put aside so the counter can serve the next customer;
    // its pending attempt stays exactly as it is.
    if (o.status !== 'awaiting_payment') assertEditable(o);
    if (liveLines(o).length === 0) throw new DomainError('Nothing to hold yet.');
    await db.orders.put({ ...o, held: true, updatedAt: nowOf(ctx).toISOString() });
    if ((await getActiveOrderId()) === orderId) await metaSet('activeOrderId', null);
    await audit(ctx, { action: 'order.hold', entity: 'order', entityId: orderId, ...(o.status === 'awaiting_payment' ? { detail: 'Held with a UPI payment still pending' } : {}) });
  });
}

export async function resumeOrder(ctx: Ctx, orderId: string) {
  const db = getDb();
  await db.transaction('rw', [db.orders, db.meta, db.audit], async () => {
    const o = await db.orders.get(orderId);
    if (!o || o.status === 'completed' || o.status === 'voided') throw new DomainError('That order can no longer be resumed.');
    const activeId = await getActiveOrderId();
    if (activeId && activeId !== orderId) {
      const active = await db.orders.get(activeId);
      if (active && liveLines(active).length > 0 && !active.held && active.status !== 'completed' && active.status !== 'voided') {
        await db.orders.put({ ...active, held: true, updatedAt: nowOf(ctx).toISOString() });
        await audit(ctx, { action: 'order.hold', entity: 'order', entityId: active.id, detail: 'Held automatically to resume another order' });
      } else if (active && liveLines(active).length === 0 && active.status === 'draft') {
        await db.orders.delete(active.id);
      }
    }
    await db.orders.put({ ...o, held: false, updatedAt: nowOf(ctx).toISOString() });
    await metaSet('activeOrderId', orderId);
    await audit(ctx, { action: 'order.resume', entity: 'order', entityId: orderId });
  });
}

export async function applyDiscount(ctx: Ctx, orderId: string, d: Omit<Discount, 'approvedAt'>, managerPin?: string) {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.audit], async () => {
    requireApproval(ctx, managerPin);
    const o = await db.orders.get(orderId);
    if (!o) throw new DomainError('Order not found.');
    assertEditable(o);
    if (!d.reason.trim()) throw new DomainError('A reason is required.');
    if (d.kind === 'percent' && (d.value <= 0 || d.value > 5000)) throw new DomainError('Percentage discounts must be between 0.01% and 50% in the demo rules.');
    if (d.kind === 'fixed' && d.value <= 0) throw new DomainError('Enter an amount above ₹0.');
    const discount: Discount = { ...d, reason: d.reason.trim(), approvedAt: nowOf(ctx).toISOString() };
    await db.orders.put({ ...o, discount, updatedAt: discount.approvedAt });
    await audit(ctx, { action: 'order.discount', entity: 'order', entityId: orderId, reason: discount.reason, detail: `${d.kind === 'percent' ? `${d.value / 100}%` : formatINR(d.value)} approved by ${d.approvedBy}` });
  });
}
export async function removeDiscount(ctx: Ctx, orderId: string) {
  const db = getDb();
  await db.transaction('rw', [db.orders, db.audit], async () => {
    const o = await db.orders.get(orderId);
    if (!o || !o.discount) return;
    assertEditable(o);
    const { discount: _removed, ...rest } = o;
    await db.orders.put({ ...rest, updatedAt: nowOf(ctx).toISOString() });
    await audit(ctx, { action: 'order.discount.remove', entity: 'order', entityId: orderId });
  });
}

async function assignToken(o: Order, at: Date): Promise<Order> {
  if (o.token) return o;
  const settings = await getSettings();
  const bd = businessDate(at, settings.cutoffHour);
  const token = await nextSeq(`tokenSeq:${bd}`);
  return { ...o, token, businessDate: bd };
}

// ---------- kitchen ----------
export async function sendToKitchen(ctx: Ctx, orderId: string, opId: string): Promise<KitchenTicket[]> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.tickets, db.meta, db.audit, db.ops], async () => {
    const prior = await priorOp('sendToKitchen', opId, { orderId });
    if (prior) return db.tickets.where('orderId').equals(orderId).filter((t) => t.opId === opId).toArray();
    let o = await db.orders.get(orderId);
    if (!o) throw new DomainError('Order not found.');
    assertEditable(o);
    const delta = kitchenDelta(o.lines);
    if (delta.length === 0) throw new DomainError('Nothing new to send to the kitchen.');
    const at = nowOf(ctx);
    o = await assignToken(o, at);
    const existing = await db.tickets.where('orderId').equals(orderId).toArray();
    const created: KitchenTicket[] = [];
    const reg = await getRegister();
    for (const d of delta) {
      const first = existing.filter((t) => t.station === d.station).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
      const make = async (kind: KitchenTicket['kind'], lines: KitchenTicket['lines'], link?: KitchenTicket) => {
        const seq = await nextSeq('ticketSeq');
        const t: KitchenTicket = {
          id: newId('kt'), code: `${reg?.label ?? 'R1'}-K${String(seq).padStart(4, '0')}`, orderId, station: d.station, kind,
          ...(link ? { linkedTo: link.id, linkedCode: link.code } : {}),
          ...(o!.token ? { token: o!.token } : {}),
          orderType: o!.type, tableLabel: o!.tableLabel, lines, status: 'new', createdAt: at.toISOString(), statusAt: at.toISOString(), opId,
        };
        await db.tickets.add(t);
        created.push(t);
        return t;
      };
      let anchor = first;
      if (d.additions.length) {
        const t = await make(anchor ? 'addition' : 'new', d.additions, anchor);
        anchor = anchor ?? t;
      }
      if (d.cancellations.length) await make('cancellation', d.cancellations, anchor);
    }
    const lines = o.lines.filter((l) => l.qty > 0).map((l) => ({ ...l, sentQty: l.qty }));
    await db.orders.put({ ...o, lines, status: o.status === 'draft' ? 'sent' : o.status, updatedAt: at.toISOString() });
    await recordOp(ctx, 'sendToKitchen', opId, { orderId }, orderId);
    await audit(ctx, { action: 'kitchen.send', entity: 'order', entityId: orderId, detail: created.map((t) => `${t.code} ${t.kind} (${t.station})`).join(', ') });
    return created;
  });
}

export async function setTicketStatus(ctx: Ctx, ticketId: string, status: TicketStatus) {
  const db = getDb();
  await db.transaction('rw', [db.tickets, db.audit], async () => {
    const t = await db.tickets.get(ticketId);
    if (!t || t.status === status) return;
    await db.tickets.put({ ...t, status, statusAt: nowOf(ctx).toISOString() });
    await audit(ctx, { action: `ticket.${status}`, entity: 'ticket', entityId: ticketId, detail: t.code });
  });
}

// ---------- payment ----------
async function finalizeSale(ctx: Ctx, o: Order, tender: Tender, opId: string): Promise<Sale> {
  const db = getDb();
  const at = nowOf(ctx);
  const settings = await getSettings();
  const reg = await getRegister();
  const totals = orderTotals(liveLines(o), DEMO_TAX, o.discount);
  const seq = await nextSeq('receiptSeq');
  const withToken = await assignToken(o, at);
  const sale: Sale = {
    id: newId('sale'), orderId: o.id, receiptNo: `${reg?.label ?? 'R1'}-${String(seq).padStart(6, '0')}`,
    registerId: o.registerId, outletId: reg?.outletId ?? 'outlet_demo', shiftId: tender.shiftId,
    businessDate: businessDate(at, settings.cutoffHour), ...(withToken.token ? { token: withToken.token } : {}),
    orderType: o.type, tableLabel: o.tableLabel, lines: saleLines(liveLines(o), totals),
    totals: { subtotal: totals.subtotal, discount: totals.discount, taxable: totals.taxable, tax: totals.tax, total: totals.total },
    tax: { ...DEMO_TAX }, ...(o.discount ? { discount: { ...o.discount } } : {}), tenderIds: [tender.id],
    cashier: ctx.actor.name, createdAt: at.toISOString(), demo: true, opId,
  };
  await db.sales.add(sale); // &orderId unique index: a second sale for this order fails here
  await db.orders.put({ ...withToken, status: 'completed', saleId: sale.id, held: false, updatedAt: sale.createdAt });
  if ((await getActiveOrderId()) === o.id) await metaSet('activeOrderId', null);
  return sale;
}

export interface CheckoutResult { sale: Sale; tender: Tender; alreadySaved: boolean }

/** Cash sale: sale, tender, order status, audit and op record are written together or not at all. */
export async function checkoutCash(ctx: Ctx, input: { orderId: string; tendered: Paise; opId: string }): Promise<CheckoutResult> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.sales, db.tenders, db.meta, db.audit, db.ops, db.shifts], async () => {
    const payload = { orderId: input.orderId, tendered: input.tendered, m: 'cash' };
    const prior = await priorOp('checkout', input.opId, payload);
    if (prior) {
      const sale = (await db.sales.get(prior))!;
      return { sale, tender: (await db.tenders.get(sale.tenderIds[0]!))!, alreadySaved: true };
    }
    const existing = await db.sales.where('orderId').equals(input.orderId).first();
    if (existing) return { sale: existing, tender: (await db.tenders.get(existing.tenderIds[0]!))!, alreadySaved: true };
    const o = await db.orders.get(input.orderId);
    if (!o) throw new DomainError('Order not found.');
    if (o.status === 'voided') throw new DomainError('This order was voided.');
    if (o.status === 'awaiting_payment') throw new DomainError('A UPI payment is pending for this order. Confirm it, cancel it or switch it to cash first.');
    if (liveLines(o).length === 0) throw new DomainError('The order is empty.');
    const shift = await getOpenShift();
    if (!shift) throw new DomainError('Open a shift before taking payment.');
    const total = orderTotals(liveLines(o), DEMO_TAX, o.discount).total;
    if (!Number.isSafeInteger(input.tendered) || input.tendered < total) throw new DomainError(`Cash received must be at least ${formatINR(total)}.`);
    const at = nowOf(ctx).toISOString();
    const tender: Tender = {
      id: newId('td'), orderId: o.id, shiftId: shift.id, method: 'cash', amount: total, tendered: input.tendered,
      change: input.tendered - total, status: 'confirmed', createdAt: at, createdBy: ctx.actor.name, confirmedAt: at, confirmedBy: ctx.actor.name, opId: input.opId,
    };
    const sale = await finalizeSale(ctx, { ...o, shiftId: shift.id }, tender, input.opId);
    await db.tenders.add({ ...tender, saleId: sale.id });
    await recordOp(ctx, 'checkout', input.opId, payload, sale.id);
    await audit(ctx, { action: 'sale.complete', entity: 'sale', entityId: sale.id, detail: `${sale.receiptNo} cash ${formatINR(total)}, received ${formatINR(input.tendered)}, change ${formatINR(tender.change ?? 0)}` });
    return { sale, tender: { ...tender, saleId: sale.id }, alreadySaved: false };
  });
}

export async function pendingTenderFor(orderId: string) {
  return getDb().tenders.where('orderId').equals(orderId).filter((t) => t.status === 'pending').first();
}

/** Starts a simulated external UPI collection. Nothing is counted until staff confirm it against the merchant record. */
export async function startUpi(ctx: Ctx, input: { orderId: string; opId: string }): Promise<Tender> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.tenders, db.sales, db.shifts, db.audit, db.ops, db.meta], async () => {
    const prior = await priorOp('startUpi', input.opId, { orderId: input.orderId });
    if (prior) return (await db.tenders.get(prior))!;
    if (await db.sales.where('orderId').equals(input.orderId).first()) throw new DomainError('This order is already paid.');
    const pending = await pendingTenderFor(input.orderId);
    if (pending) return pending;
    const o = await db.orders.get(input.orderId);
    if (!o) throw new DomainError('Order not found.');
    assertEditable(o);
    if (liveLines(o).length === 0) throw new DomainError('The order is empty.');
    const shift = await getOpenShift();
    if (!shift) throw new DomainError('Open a shift before taking payment.');
    const at = nowOf(ctx);
    const total = orderTotals(liveLines(o), DEMO_TAX, o.discount).total;
    const providerRef = `SIMQR-${String(await nextSeq('qrSeq')).padStart(6, '0')}`;
    const tender: Tender = { id: newId('td'), orderId: o.id, shiftId: shift.id, method: 'upi_sim', amount: total, status: 'pending', createdAt: at.toISOString(), createdBy: ctx.actor.name, opId: input.opId, providerRef, checks: 0 };
    await db.tenders.add(tender);
    const withToken = await assignToken(o, at);
    await db.orders.put({ ...withToken, status: 'awaiting_payment', updatedAt: at.toISOString() });
    await recordOp(ctx, 'startUpi', input.opId, { orderId: input.orderId }, tender.id);
    await audit(ctx, { action: 'tender.upi.pending', entity: 'tender', entityId: tender.id, detail: `Simulated UPI ${formatINR(total)} pending, ref ${providerRef}` });
    return tender;
  });
}

/** Simulator only: the customer's UPI payment shows up in the (simulated) merchant app. */
export async function simulateMerchantPayment(ctx: Ctx, input: { tenderId?: string; amount: Paise; ref?: string }): Promise<MerchantRecord> {
  const db = getDb();
  return db.transaction('rw', [db.merchant, db.tenders, db.sales, db.issues, db.audit, db.shifts], async () => {
    const at = nowOf(ctx).toISOString();
    const rec: MerchantRecord = {
      id: newId('mr'), ref: input.ref ?? `SIM${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`, amount: input.amount, receivedAt: at,
      ...(input.tenderId ? { forTenderId: input.tenderId } : {}),
    };
    await db.merchant.add(rec);
    if (input.tenderId) {
      const t = await db.tenders.get(input.tenderId);
      const paid = t ? await db.sales.where('orderId').equals(t.orderId).first() : undefined;
      if (t && paid && t.status !== 'confirmed') {
        await raiseIssue(ctx, {
          kind: 'possible_duplicate_collection', orderId: t.orderId, tenderId: t.id, merchantRecordId: rec.id, amount: rec.amount, saleId: paid.id,
          message: `UPI ${formatINR(rec.amount)} (ref ${rec.ref}) arrived after this order was paid another way (${paid.receiptNo}). Check the merchant app and refund the customer if they paid twice.`,
        });
      } else if (t && (t.status === 'superseded' || t.status === 'cancelled' || t.status === 'failed' || t.status === 'expired')) {
        await raiseIssue(ctx, {
          kind: 'late_payment', orderId: t.orderId, tenderId: t.id, merchantRecordId: rec.id, amount: rec.amount,
          message: `UPI ${formatINR(rec.amount)} (ref ${rec.ref}) arrived after this attempt was marked ${t.status}. The order is not paid. Ask the customer, then either take the order to payment again or refund them in the merchant app.`,
        });
      } else if (t && t.status === 'confirmed') {
        await raiseIssue(ctx, {
          kind: 'possible_duplicate_collection', orderId: t.orderId, tenderId: t.id, merchantRecordId: rec.id, amount: rec.amount,
          message: `A second UPI ${formatINR(rec.amount)} (ref ${rec.ref}) arrived for an order already paid by UPI. Check for a double payment.`,
        });
      }
    }
    await audit(ctx, { action: 'simulator.merchant_record', entity: 'tender', entityId: input.tenderId ?? rec.id, detail: `Simulated merchant record ${rec.ref} ${formatINR(rec.amount)}` });
    return rec;
  });
}

/** Staff checked the (simulated) merchant app and found the payment: complete the sale once. */
export async function confirmUpi(ctx: Ctx, input: { tenderId: string; merchantRecordId: string; opId: string }): Promise<CheckoutResult> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.sales, db.tenders, db.merchant, db.meta, db.audit, db.ops, db.shifts, db.issues], async () => {
    const payload = { t: input.tenderId, r: input.merchantRecordId };
    const prior = await priorOp('confirmUpi', input.opId, payload);
    if (prior) { const sale = (await db.sales.get(prior))!; return { sale, tender: (await db.tenders.get(input.tenderId))!, alreadySaved: true }; }
    const t = await db.tenders.get(input.tenderId);
    if (!t) throw new DomainError('Payment attempt not found.');
    const existing = await db.sales.where('orderId').equals(t.orderId).first();
    if (existing) return { sale: existing, tender: t, alreadySaved: true };
    if (t.status !== 'pending') throw new DomainError(`This UPI attempt is ${t.status}; it can't be confirmed.`);
    const rec = await db.merchant.get(input.merchantRecordId);
    if (!rec) throw new DomainError('Merchant record not found.');
    if (rec.matchedTenderId) throw new DomainError(`Merchant record ${rec.ref} is already matched to another bill.`);
    if (rec.amount !== t.amount) throw new DomainError(`Amounts don't match: merchant record ${formatINR(rec.amount)}, bill ${formatINR(t.amount)}.`);
    const o = await db.orders.get(t.orderId);
    if (!o) throw new DomainError('Order not found.');
    const total = orderTotals(liveLines(o), DEMO_TAX, o.discount).total;
    if (total !== t.amount) throw new DomainError('The order changed after this UPI attempt started. Cancel the attempt and start again.');
    const at = nowOf(ctx).toISOString();
    const confirmed: Tender = { ...t, status: 'confirmed', confirmedAt: at, confirmedBy: ctx.actor.name, merchantRef: rec.ref, verifiedBy: 'staff_merchant_app' };
    const sale = await finalizeSale(ctx, o, confirmed, input.opId);
    await db.tenders.put({ ...confirmed, saleId: sale.id });
    await db.merchant.put({ ...rec, matchedTenderId: t.id });
    await recordOp(ctx, 'confirmUpi', input.opId, payload, sale.id);
    await audit(ctx, { action: 'sale.complete', entity: 'sale', entityId: sale.id, detail: `${sale.receiptNo} staff-confirmed UPI ${formatINR(t.amount)} ref ${rec.ref}` });
    return { sale, tender: { ...confirmed, saleId: sale.id }, alreadySaved: false };
  });
}

/** Customer didn't pay, or staff are switching to cash. The attempt stays on record; the order becomes editable again. */
export async function closeUpiAttempt(ctx: Ctx, input: { tenderId: string; reason: string; switchingToCash: boolean }) {
  const db = getDb();
  await db.transaction('rw', [db.orders, db.tenders, db.merchant, db.issues, db.audit, db.shifts], async () => {
    const t = await db.tenders.get(input.tenderId);
    if (!t || t.status !== 'pending') return;
    const status = input.switchingToCash ? 'superseded' : 'cancelled';
    await db.tenders.put({ ...t, status, closedReason: input.reason });
    const o = await db.orders.get(t.orderId);
    if (o && o.status === 'awaiting_payment') {
      await db.orders.put({ ...o, status: o.lines.some((l) => l.sentQty > 0) ? 'sent' : 'draft', updatedAt: nowOf(ctx).toISOString() });
    }
    const arrived = await db.merchant.where('forTenderId').equals(t.id).filter((r) => !r.matchedTenderId).first();
    if (input.switchingToCash || arrived) {
      await raiseIssue(ctx, {
        kind: arrived ? 'unmatched_merchant_record' : 'upi_superseded', orderId: t.orderId, tenderId: t.id, amount: t.amount,
        ...(arrived ? { merchantRecordId: arrived.id } : {}),
        message: arrived
          ? `A UPI payment of ${formatINR(arrived.amount)} (ref ${arrived.ref}) was received for an attempt that was closed. Match or refund it.`
          : `UPI ${formatINR(t.amount)} was abandoned for cash. Before closing the shift, check the merchant app that no UPI arrived for this order.`,
      });
    }
    await audit(ctx, { action: `tender.upi.${status}`, entity: 'tender', entityId: t.id, reason: input.reason });
  });
}

// ---------- simulated payment provider (dynamic QR) ----------
// Stands in for an order-linked dynamic QR provider. The provider never pushes "pending"; the till has to ask.
// Each outcome is recorded as a provider event against the attempt's reference. Events are de-duplicated by
// their provider reference, so a notification delivered twice is applied once.

export type ProviderSimEvent = 'failure' | 'expired' | 'no_answer' | 'duplicate_success';

/** Simulator only: what the provider will say about this attempt the next time the till checks. */
export async function simulateProviderEvent(ctx: Ctx, input: { tenderId: string; event: ProviderSimEvent }) {
  const db = getDb();
  await db.transaction('rw', [db.merchant, db.tenders, db.meta, db.audit], async () => {
    const t = await db.tenders.get(input.tenderId);
    if (!t) throw new DomainError('Payment attempt not found.');
    const at = nowOf(ctx).toISOString();
    if (input.event === 'no_answer') {
      await metaSet(`sim.noAnswer:${t.id}`, (await metaGet<number>(`sim.noAnswer:${t.id}`, 0)) + 1);
    } else if (input.event === 'duplicate_success') {
      const ref = `SIM${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`;
      for (let i = 0; i < 2; i++) {
        if (await db.merchant.where('ref').equals(ref).first()) {
          await audit(ctx, { action: 'simulator.duplicate_notification_ignored', entity: 'tender', entityId: t.id, detail: `Provider sent ${ref} again; already recorded, ignored` });
          continue;
        }
        await db.merchant.add({ id: newId('mr'), ref, amount: t.amount, receivedAt: at, forTenderId: t.id, kind: 'success' });
      }
    } else {
      await db.merchant.add({ id: newId('mr'), ref: `SIM${input.event === 'failure' ? 'F' : 'X'}${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`, amount: 0, receivedAt: at, forTenderId: t.id, kind: input.event });
    }
    await audit(ctx, { action: `simulator.provider.${input.event}`, entity: 'tender', entityId: t.id, detail: `Simulated provider event for ${t.providerRef ?? t.id}` });
  });
}

export interface StatusCheck { result: StatusCheckResult; tender: Tender; sale?: Sale; alreadySaved?: boolean; message: string }

/**
 * "Check payment status": asks the (simulated) provider about one attempt and acts only on its answer.
 * Success with the exact amount completes the sale once (provider-verified). Failure or expiry closes the
 * attempt and unlocks the order. Pending, no answer or no connection keep it pending: nothing is counted
 * and the cashier is told not to collect again. A wrong amount never completes the sale and is flagged.
 */
export async function checkPaymentStatus(ctx: Ctx, input: { tenderId: string; online: boolean; opId: string }): Promise<StatusCheck> {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.sales, db.tenders, db.merchant, db.meta, db.audit, db.ops, db.shifts, db.issues], async () => {
    const t = await db.tenders.get(input.tenderId);
    if (!t) throw new DomainError('Payment attempt not found.');
    const at = nowOf(ctx);
    const time = formatTime(at.toISOString());
    if (t.status === 'confirmed') {
      const sale = t.saleId ? await db.sales.get(t.saleId) : await db.sales.where('orderId').equals(t.orderId).first();
      return { result: 'confirmed', tender: t, ...(sale ? { sale } : {}), alreadySaved: true, message: `Already confirmed${sale ? `: ${sale.receiptNo}` : ''}.` };
    }
    if (t.status !== 'pending') throw new DomainError(`This attempt is ${t.status}. Start a new attempt or take cash.`);
    const note = async (result: StatusCheckResult, detail: string) => {
      const next: Tender = { ...t, lastCheckAt: at.toISOString(), lastCheckResult: result, checks: (t.checks ?? 0) + 1 };
      await db.tenders.put(next);
      await audit(ctx, { action: `tender.check.${result}`, entity: 'tender', entityId: t.id, detail });
      return next;
    };
    if (!input.online) {
      return { result: 'unreachable', tender: await note('unreachable', 'Provider unreachable: device offline'), message: `Can't reach the payment provider at ${time} (no connection). Still pending. Don't collect again; check when back online or close this attempt.` };
    }
    const naKey = `sim.noAnswer:${t.id}`;
    const noAnswer = await metaGet<number>(naKey, 0);
    if (noAnswer > 0) {
      await metaSet(naKey, noAnswer - 1);
      return { result: 'no_answer', tender: await note('no_answer', 'Provider did not answer'), message: `No answer from the payment provider at ${time}. Payment is still pending. Check again before collecting again.` };
    }
    const events = await db.merchant.where('forTenderId').equals(t.id).toArray();
    const success = events.find((e) => (e.kind ?? 'success') === 'success' && !e.matchedTenderId);
    const closing = events.find((e) => e.kind === 'failure' || e.kind === 'expired');
    if (success) {
      if (success.amount !== t.amount) {
        const already = await db.issues.where('orderId').equals(t.orderId).filter((i) => i.kind === 'amount_mismatch' && i.tenderId === t.id).first();
        if (!already) {
          await raiseIssue(ctx, { kind: 'amount_mismatch', orderId: t.orderId, tenderId: t.id, merchantRecordId: success.id, amount: success.amount,
            message: `Provider reports ${formatINR(success.amount)} (ref ${success.ref}) for an order of ${formatINR(t.amount)}. No sale was recorded. Collect the difference another way only after a manager checks, or refund it in the merchant app.` });
        }
        return { result: 'amount_mismatch', tender: await note('amount_mismatch', `Provider amount ${formatINR(success.amount)} ≠ ${formatINR(t.amount)}`), message: `The provider reports ${formatINR(success.amount)}, but the order is ${formatINR(t.amount)}. Not confirmed. A manager needs to check this before anything else is collected.` };
      }
      const payload = { t: t.id, r: success.id };
      const prior = await priorOp('checkStatus', input.opId, payload);
      if (prior) { const sale = (await db.sales.get(prior))!; return { result: 'confirmed', tender: (await db.tenders.get(t.id))!, sale, alreadySaved: true, message: `Already confirmed: ${sale.receiptNo}.` }; }
      const existing = await db.sales.where('orderId').equals(t.orderId).first();
      if (existing) return { result: 'confirmed', tender: t, sale: existing, alreadySaved: true, message: `This order was already paid: ${existing.receiptNo}.` };
      const o = await db.orders.get(t.orderId);
      if (!o) throw new DomainError('Order not found.');
      if (orderTotals(liveLines(o), DEMO_TAX, o.discount).total !== t.amount) throw new DomainError('The order changed after this UPI attempt started. Cancel the attempt and start again.');
      const iso = at.toISOString();
      const confirmed: Tender = { ...t, status: 'confirmed', confirmedAt: iso, confirmedBy: ctx.actor.name, merchantRef: success.ref, verifiedBy: 'provider_status', lastCheckAt: iso, lastCheckResult: 'confirmed', checks: (t.checks ?? 0) + 1 };
      const sale = await finalizeSale(ctx, o, confirmed, input.opId);
      await db.tenders.put({ ...confirmed, saleId: sale.id });
      await db.merchant.put({ ...success, matchedTenderId: t.id });
      await recordOp(ctx, 'checkStatus', input.opId, payload, sale.id);
      await audit(ctx, { action: 'sale.complete', entity: 'sale', entityId: sale.id, detail: `${sale.receiptNo} provider-verified UPI ${formatINR(t.amount)} ref ${success.ref} (${t.providerRef ?? ''})` });
      return { result: 'confirmed', tender: { ...confirmed, saleId: sale.id }, sale, alreadySaved: false, message: `Payment confirmed by the provider at ${time}.` };
    }
    if (closing) {
      const status = closing.kind === 'failure' ? 'failed' : 'expired';
      const reason = status === 'failed' ? 'Provider reported the payment failed' : 'The QR expired before the customer paid';
      const closed: Tender = { ...t, status, closedReason: reason, lastCheckAt: at.toISOString(), lastCheckResult: status, checks: (t.checks ?? 0) + 1 };
      await db.tenders.put(closed);
      const o = await db.orders.get(t.orderId);
      if (o && o.status === 'awaiting_payment') await db.orders.put({ ...o, status: o.lines.some((l) => l.sentQty > 0) ? 'sent' : 'draft', updatedAt: at.toISOString() });
      await audit(ctx, { action: `tender.upi.${status}`, entity: 'tender', entityId: t.id, reason });
      return { result: status, tender: closed, message: status === 'failed' ? `Payment failed (provider, ${time}). Nothing was collected. Start a new attempt or take cash.` : `The QR expired (${time}). Nothing was collected. Start a new attempt or take cash.` };
    }
    return { result: 'pending', tender: await note('pending', 'Provider says pending'), message: `Still pending at ${time}. Payment is still pending. Check status before collecting again.` };
  });
}

/** Writes and removes a tiny record to confirm the browser can save again after a storage error. */
export async function checkStorage() {
  const db = getDb();
  await db.meta.put({ key: 'storageCheck', value: new Date().toISOString() });
  await db.meta.delete('storageCheck');
}

// ---------- voids and refunds ----------
export async function voidOrder(ctx: Ctx, input: { orderId: string; reason: string; approvedBy: string; opId: string; managerPin?: string }) {
  const db = getDb();
  return db.transaction('rw', [db.orders, db.tickets, db.tenders, db.meta, db.audit, db.ops], async () => {
    requireApproval(ctx, input.managerPin);
    const payload = { o: input.orderId };
    if (await priorOp('void', input.opId, payload)) return;
    const o = await db.orders.get(input.orderId);
    if (!o) throw new DomainError('Order not found.');
    if (o.status === 'completed') throw new DomainError('Paid orders are corrected with a refund, not a void.');
    if (o.status === 'voided') return;
    if (await pendingTenderFor(o.id)) throw new DomainError('Close the pending UPI attempt before voiding.');
    if (!input.reason.trim()) throw new DomainError('A reason is required.');
    const at = nowOf(ctx).toISOString();
    const sent = o.lines.filter((l) => l.sentQty > 0);
    const reg = await getRegister();
    const stations = [...new Set(sent.map((l) => l.station))] as Station[];
    for (const station of stations) {
      const anchor = (await db.tickets.where('orderId').equals(o.id).toArray()).filter((t) => t.station === station).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
      const seq = await nextSeq('ticketSeq');
      await db.tickets.add({
        id: newId('kt'), code: `${reg?.label ?? 'R1'}-K${String(seq).padStart(4, '0')}`, orderId: o.id, station, kind: 'void',
        ...(anchor ? { linkedTo: anchor.id, linkedCode: anchor.code } : {}), ...(o.token ? { token: o.token } : {}), orderType: o.type, tableLabel: o.tableLabel,
        lines: sent.filter((l) => l.station === station).map((l) => ({ lineId: l.id, name: l.name, ...(l.variantName ? { variantName: l.variantName } : {}), modifiers: l.modifiers.map((m) => m.name), note: l.note, qty: l.sentQty })),
        status: 'new', createdAt: at, statusAt: at, opId: input.opId,
      });
    }
    await db.orders.put({ ...o, status: 'voided', held: false, void: { reason: input.reason.trim(), approvedBy: input.approvedBy, at }, updatedAt: at });
    if ((await getActiveOrderId()) === o.id) await metaSet('activeOrderId', null);
    await recordOp(ctx, 'void', input.opId, payload, o.id);
    await audit(ctx, { action: 'order.void', entity: 'order', entityId: o.id, reason: input.reason.trim(), detail: `Approved by ${input.approvedBy}${stations.length ? '; kitchen told to stop' : ''}` });
  });
}

export async function refundSale(ctx: Ctx, input: { saleId: string; reason: string; approvedBy: string; opId: string; managerPin?: string }): Promise<Refund> {
  const db = getDb();
  return db.transaction('rw', [db.sales, db.tenders, db.refunds, db.shifts, db.audit, db.ops], async () => {
    requireApproval(ctx, input.managerPin);
    const payload = { s: input.saleId };
    const prior = await priorOp('refund', input.opId, payload);
    if (prior) return (await db.refunds.get(prior))!;
    const existing = await db.refunds.where('saleId').equals(input.saleId).first();
    if (existing) return existing;
    const sale = await db.sales.get(input.saleId);
    if (!sale) throw new DomainError('Sale not found.');
    const tenders = await db.tenders.bulkGet(sale.tenderIds);
    if (tenders.some((t) => !t || t.method !== 'cash')) throw new DomainError('In this demo only cash sales can be refunded here. Refund UPI in the merchant app and record it with your manager.');
    const shift = await getOpenShift();
    if (!shift) throw new DomainError('Open a shift first: the refund is cash leaving today\'s drawer.');
    if (!input.reason.trim()) throw new DomainError('A reason is required.');
    const refund: Refund = {
      id: newId('rf'), saleId: sale.id, receiptNo: sale.receiptNo, shiftId: shift.id, method: 'cash', amount: sale.totals.total,
      reason: input.reason.trim(), approvedBy: input.approvedBy, createdAt: nowOf(ctx).toISOString(), createdBy: ctx.actor.name, opId: input.opId,
    };
    await db.refunds.add(refund);
    await recordOp(ctx, 'refund', input.opId, payload, refund.id);
    await audit(ctx, { action: 'sale.refund', entity: 'refund', entityId: refund.id, reason: refund.reason, detail: `${sale.receiptNo} ${formatINR(refund.amount)} cash, approved by ${input.approvedBy}${sale.shiftId !== shift.id ? ' (original sale in an earlier shift)' : ''}` });
    return refund;
  });
}

// ---------- receipts ----------
export async function recordPrint(ctx: Ctx, saleId: string, width: 58 | 80): Promise<PrintRequest> {
  const db = getDb();
  return db.transaction('rw', [db.prints, db.sales, db.audit], async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new DomainError('Sale not found.');
    const copy = (await db.prints.where('saleId').equals(saleId).count()) + 1;
    const p: PrintRequest = { id: newId('pr'), kind: 'receipt', saleId, receiptNo: sale.receiptNo, width, copy, duplicate: copy > 1, requestedAt: nowOf(ctx).toISOString(), requestedBy: ctx.actor.name };
    await db.prints.add(p);
    await audit(ctx, { action: 'print.requested', entity: 'print', entityId: p.id, detail: `${sale.receiptNo} ${width} mm${p.duplicate ? ` duplicate #${copy}` : ''}` });
    return p;
  });
}

// ---------- issues ----------
async function raiseIssue(ctx: Ctx, i: Omit<Issue, 'id' | 'status' | 'createdAt'>) {
  const shift = await getOpenShift();
  await getDb().issues.add({ id: newId('is'), status: 'open', createdAt: nowOf(ctx).toISOString(), ...(shift ? { shiftId: shift.id } : {}), ...i });
}
export async function resolveIssue(ctx: Ctx, issueId: string, resolution: string) {
  const db = getDb();
  await db.transaction('rw', [db.issues, db.audit], async () => {
    const i = await db.issues.get(issueId);
    if (!i || i.status === 'resolved') return;
    if (!resolution.trim()) throw new DomainError('Write what was done.');
    const at = nowOf(ctx).toISOString();
    await db.issues.put({ ...i, status: 'resolved', resolvedAt: at, resolvedBy: ctx.actor.name, resolution: resolution.trim() });
    await audit(ctx, { action: 'issue.resolve', entity: 'issue', entityId: issueId, reason: resolution.trim() });
  });
}

// ---------- shift close ----------
export async function shiftSummary(shiftId: string): Promise<ShiftSummary> {
  const db = getDb();
  const shift = await db.shifts.get(shiftId);
  if (!shift) throw new DomainError('Shift not found.');
  const sales = await db.sales.where('shiftId').equals(shiftId).toArray();
  const tenders = await db.tenders.where('shiftId').equals(shiftId).toArray();
  const refunds = await db.refunds.where('shiftId').equals(shiftId).toArray();
  const voids = await db.orders.where('shiftId').equals(shiftId).filter((o) => o.status === 'voided').count();
  const confirmed = tenders.filter((t) => t.status === 'confirmed');
  const pending = tenders.filter((t) => t.status === 'pending');
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const cashSales = sum(confirmed.filter((t) => t.method === 'cash').map((t) => t.amount));
  const cashRefunds = sum(refunds.map((r) => r.amount));
  const salesTotal = sum(sales.map((s) => s.totals.total));
  return {
    openingFloat: shift.openingFloat,
    salesCount: sales.length,
    grossSales: sum(sales.map((s) => s.totals.subtotal)),
    discounts: sum(sales.map((s) => s.totals.discount)),
    tax: sum(sales.map((s) => s.totals.tax)),
    salesTotal,
    cashSales,
    upiConfirmed: sum(confirmed.filter((t) => t.method === 'upi_sim').map((t) => t.amount)),
    refundsCount: refunds.length,
    cashRefunds,
    netSales: salesTotal - cashRefunds,
    expectedCash: shift.openingFloat + cashSales - cashRefunds,
    voidsCount: voids,
    pendingUpiCount: pending.length,
    pendingUpiValue: sum(pending.map((t) => t.amount)),
  };
}

export async function openIssuesFor(shiftId?: string) {
  const db = getDb();
  const stored = await db.issues.where('status').equals('open').toArray();
  const pending = await db.tenders.where('status').equals('pending').toArray();
  const openOrders = await db.orders.where('status').anyOf(['draft', 'sent']).filter((o) => o.lines.some((l) => l.qty > 0) && (!shiftId || o.shiftId === shiftId)).toArray();
  return { stored, pending, openOrders };
}

export async function closeShift(ctx: Ctx, input: { shiftId: string; countedCash: Paise; explanation: string; opId: string }): Promise<Shift> {
  const db = getDb();
  return db.transaction('rw', [db.shifts, db.sales, db.tenders, db.refunds, db.orders, db.issues, db.audit, db.ops, db.meta], async () => {
    const payload = { s: input.shiftId, c: input.countedCash };
    const prior = await priorOp('closeShift', input.opId, payload);
    if (prior) return (await db.shifts.get(prior))!;
    const shift = await db.shifts.get(input.shiftId);
    if (!shift) throw new DomainError('Shift not found.');
    if (shift.status === 'closed') return shift; // a second tab or a double-click sees the existing close
    if (ctx.actor.role !== 'manager') throw new DomainError('Only a manager can close the shift. Switch to the manager role.');
    if (!Number.isSafeInteger(input.countedCash) || input.countedCash < 0) throw new DomainError('Enter the cash you counted.');
    const policy = await getSettings();
    const pendingHere = await db.tenders.where('status').equals('pending').filter((t) => t.shiftId === shift.id).toArray();
    if (policy.pendingBlocksClose && pendingHere.length) {
      throw new DomainError(`Close is blocked by the outlet's policy: ${pendingHere.length} digital payment${pendingHere.length === 1 ? ' is' : 's are'} still pending (${pendingHere.map((t) => formatINR(t.amount)).join(', ')}). Check the status or close the attempt first.`);
    }
    const summary = await shiftSummary(shift.id);
    const variance = input.countedCash - summary.expectedCash;
    if (variance !== 0 && input.explanation.trim().length < 4) throw new DomainError('Explain the difference between counted and expected cash before closing.');
    const issues = await openIssuesFor(shift.id);
    const at = nowOf(ctx).toISOString();
    const close: ShiftCloseSnapshot = {
      ...summary, countedCash: input.countedCash, variance, explanation: input.explanation.trim(),
      openIssues: issues.stored.length + issues.pending.length + issues.openOrders.length, closedAt: at, closedBy: ctx.actor.name, opId: input.opId,
    };
    const closed: Shift = { ...shift, status: 'closed', closedAt: at, closedBy: ctx.actor.name, close };
    await db.shifts.put(closed);
    await metaSet('activeOrderId', null);
    await recordOp(ctx, 'closeShift', input.opId, payload, shift.id);
    await audit(ctx, { action: 'shift.close', entity: 'shift', entityId: shift.id, ...(close.explanation ? { reason: close.explanation } : {}), detail: `Expected ${formatINR(summary.expectedCash)}, counted ${formatINR(input.countedCash)}, variance ${formatINR(variance)}` });
    return closed;
  });
}

// ---------- menu ----------
export async function setAvailability(ctx: Ctx, itemId: string, available: boolean) {
  const db = getDb();
  await db.transaction('rw', [db.menu, db.audit], async () => {
    const it = await db.menu.get(itemId);
    if (!it) return;
    await db.menu.put({ ...it, available });
    await audit(ctx, { action: available ? 'menu.available' : 'menu.sold_out', entity: 'menu', entityId: itemId, detail: it.name });
  });
}
export async function updateItem(ctx: Ctx, itemId: string, patch: Partial<Pick<MenuItem, 'name' | 'price' | 'aliases' | 'favorite' | 'available' | 'station'>>) {
  const db = getDb();
  await db.transaction('rw', [db.menu, db.audit], async () => {
    const it = await db.menu.get(itemId);
    if (!it) return;
    if (patch.price !== undefined && (!Number.isSafeInteger(patch.price) || patch.price < 0)) throw new DomainError('Price must be zero or more.');
    if (patch.name !== undefined && !patch.name.trim()) throw new DomainError('Name cannot be empty.');
    const next = { ...it, ...patch };
    if (patch.price !== undefined && it.variants.length) next.variants = it.variants.map((v, i) => (i === 0 ? { ...v, price: patch.price! } : v));
    await db.menu.put(next);
    await audit(ctx, { action: 'menu.edit', entity: 'menu', entityId: itemId, detail: `${it.name}: ${Object.keys(patch).join(', ')}` });
  });
}

/** Commits a validated import in one transaction. Old orders and sales keep their own snapshots, so they don't change. */
export async function commitMenuImport(ctx: Ctx, items: Omit<MenuItem, 'id' | 'sort'>[], mode: 'replace' | 'merge') {
  const db = getDb();
  await db.transaction('rw', [db.menu, db.audit, db.meta], async () => {
    const key = (i: Pick<MenuItem, 'name' | 'category'>) => `${i.category.trim().toLowerCase()}|${i.name.trim().toLowerCase()}`;
    const existing = await db.menu.toArray();
    if (mode === 'replace') {
      await db.menu.clear();
      await db.menu.bulkAdd(items.map((it, i) => ({ ...it, id: newId('item'), sort: i })));
    } else {
      const byKey = new Map(existing.map((e) => [key(e), e]));
      let sort = existing.reduce((m, e) => Math.max(m, e.sort), 0);
      await db.menu.bulkPut(items.map((it) => {
        const old = byKey.get(key(it));
        return old ? { ...it, id: old.id, sort: old.sort } : { ...it, id: newId('item'), sort: ++sort };
      }));
    }
    await metaSet('menuCleared', false);
    await audit(ctx, { action: 'menu.import', entity: 'menu', entityId: 'menu', detail: `${items.length} items, ${mode}` });
  });
}

// ---------- backup, restore, reset ----------
export async function exportAll() {
  const db = getDb();
  const data: Record<string, unknown[]> = {};
  await db.transaction('r', ALL(), async () => {
    for (const t of LEDGER_TABLES) data[t] = await db.table(t).toArray();
  });
  return { format: 'counter-demo-backup', version: 1, exportedAt: new Date().toISOString(), demo: true, data };
}

export interface Backup { format: 'counter-demo-backup'; version: 1; exportedAt: string; demo: true; data: Record<string, unknown[]> }
/** Validates a parsed backup file without touching the database. */
export function readBackup(backup: unknown): Backup {
  const b = backup as Partial<Backup> | null;
  if (b?.format !== 'counter-demo-backup' || b.version !== 1 || !b.data) throw new DomainError('This file is not a Counter Demo backup.');
  for (const t of LEDGER_TABLES) if (!Array.isArray(b.data[t])) throw new DomainError(`Backup is missing the ${t} table.`);
  return b as Backup;
}

export async function restoreAll(backup: unknown) {
  const b = readBackup(backup);
  const db = getDb();
  await db.transaction('rw', ALL(), async () => {
    for (const t of LEDGER_TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(b.data![t]!);
    }
  });
}

export async function resetDemo(mode: 'clean' | 'example') {
  const db = getDb();
  const reg = await getRegister();
  const settings = await getSettings();
  await db.transaction('rw', ALL(), async () => {
    for (const t of LEDGER_TABLES) await db.table(t).clear();
    if (reg) await metaSet('register', reg);
    await metaSet('settings', { ...settings, guideDismissed: false });
    await seedMenuFromCsv(getOutlet().menuCsv);
  });
  if (mode === 'example') {
    const { seedExampleDay } = await import('./seed');
    await seedExampleDay();
  }
}

export function isQuotaError(e: unknown) {
  const err = e as { name?: string; inner?: { name?: string } };
  return err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError';
}
