import { newId } from './ids';
import type { MenuItem, Order, OrderLine } from './types';

export class OrderLockedError extends Error {
  constructor(status: string) {
    super(status === 'awaiting_payment'
      ? 'A payment is in progress for this order. Confirm or cancel it before changing the order.'
      : `This order is ${status} and can't be changed.`);
  }
}

export const editable = (o: Order) => o.status === 'draft' || o.status === 'sent';

export function assertEditable(o: Order) {
  if (!editable(o)) throw new OrderLockedError(o.status);
}

export interface AddChoice {
  variantId?: string;
  modifierIds?: string[];
  note?: string;
  qty?: number;
}

/** Adds an item, or bumps the quantity of an identical line that hasn't gone to the kitchen yet. */
export function addLine(order: Order, item: MenuItem, choice: AddChoice, nowIso: string): Order {
  assertEditable(order);
  if (!item.available) throw new Error(`${item.name} is sold out`);
  const variant = item.variants.find((v) => v.id === choice.variantId) ?? item.variants[0];
  const modifiers = item.modifiers.filter((m) => choice.modifierIds?.includes(m.id));
  const note = (choice.note ?? '').trim().slice(0, 120);
  const qty = Math.max(1, Math.min(99, Math.floor(choice.qty ?? 1)));
  const sig = (l: Pick<OrderLine, 'itemId' | 'variantId' | 'modifiers' | 'note'>) =>
    `${l.itemId}|${l.variantId ?? ''}|${l.modifiers.map((m) => m.id).sort().join(',')}|${l.note}`;
  const candidate: OrderLine = {
    id: newId('ln'),
    itemId: item.id,
    name: item.name,
    ...(variant ? { variantId: variant.id, variantName: variant.name } : {}),
    unitPrice: variant ? variant.price : item.price,
    modifiers: modifiers.map((m) => ({ ...m })),
    note,
    qty,
    station: item.station,
    sentQty: 0,
    addedAt: nowIso,
  };
  const same = order.lines.find((l) => l.sentQty === 0 && l.qty > 0 && sig(l) === sig(candidate));
  const lines = same
    ? order.lines.map((l) => (l === same ? { ...l, qty: Math.min(99, l.qty + qty) } : l))
    : [...order.lines, candidate];
  return { ...order, lines, updatedAt: nowIso };
}

/**
 * Changes a line's quantity. A line the kitchen never saw disappears at 0; a sent line stays as a
 * zero-quantity record until the cancellation is sent, so the kitchen is always told.
 */
export function setQty(order: Order, lineId: string, qty: number, nowIso: string): Order {
  assertEditable(order);
  const q = Math.max(0, Math.min(99, Math.floor(qty)));
  const lines = order.lines
    .map((l) => (l.id === lineId ? { ...l, qty: q } : l))
    .filter((l) => !(l.id === lineId && q === 0 && l.sentQty === 0));
  return { ...order, lines, updatedAt: nowIso };
}

export function setNote(order: Order, lineId: string, note: string, nowIso: string): Order {
  assertEditable(order);
  const line = order.lines.find((l) => l.id === lineId);
  if (!line) return order;
  if (line.sentQty > 0) throw new Error('This line is already with the kitchen. Remove it and add it again with the new note.');
  return { ...order, lines: order.lines.map((l) => (l.id === lineId ? { ...l, note: note.trim().slice(0, 120) } : l)), updatedAt: nowIso };
}

export const liveLines = (o: Pick<Order, 'lines'>) => o.lines.filter((l) => l.qty > 0);
export const itemCount = (o: Pick<Order, 'lines'>) => liveLines(o).reduce((n, l) => n + l.qty, 0);

/** Re-does an unsent line with new options (variant, modifiers, note), keeping its quantity and position. */
export function replaceLine(order: Order, lineId: string, item: MenuItem, choice: AddChoice, nowIso: string): Order {
  assertEditable(order);
  const idx = order.lines.findIndex((l) => l.id === lineId);
  const old = order.lines[idx];
  if (!old) return order;
  if (old.sentQty > 0) throw new Error('This line is already with the kitchen. Reduce it to send a cancellation, then add the item again.');
  const withNew = addLine({ ...order, lines: [] }, item, { ...choice, qty: choice.qty ?? old.qty }, nowIso).lines[0];
  if (!withNew) return order;
  const lines = order.lines.slice();
  lines[idx] = { ...withNew, id: old.id, addedAt: old.addedAt };
  return { ...order, lines, updatedAt: nowIso };
}
