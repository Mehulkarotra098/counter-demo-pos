import type { KitchenTicketLine, OrderLine, Station } from './types';

export interface StationDelta {
  station: Station;
  additions: KitchenTicketLine[];
  cancellations: KitchenTicketLine[];
}

const ticketLine = (l: OrderLine, qty: number): KitchenTicketLine => ({
  lineId: l.id,
  name: l.name,
  ...(l.variantName ? { variantName: l.variantName } : {}),
  modifiers: l.modifiers.map((m) => m.name),
  note: l.note,
  qty,
});

/**
 * What the kitchen hasn't been told yet, per station. Units added since the last send become additions;
 * units removed after they were sent become cancellations. Nothing already sent is ever dropped silently.
 */
export function kitchenDelta(lines: OrderLine[]): StationDelta[] {
  const out = new Map<Station, StationDelta>();
  const at = (s: Station) => {
    let d = out.get(s);
    if (!d) { d = { station: s, additions: [], cancellations: [] }; out.set(s, d); }
    return d;
  };
  for (const l of lines) {
    if (l.qty > l.sentQty) at(l.station).additions.push(ticketLine(l, l.qty - l.sentQty));
    else if (l.qty < l.sentQty) at(l.station).cancellations.push(ticketLine(l, l.sentQty - l.qty));
  }
  return [...out.values()].filter((d) => d.additions.length || d.cancellations.length).sort((a, b) => (a.station === 'drinks' ? -1 : 1) - (b.station === 'drinks' ? -1 : 1));
}

export const unsentCount = (lines: OrderLine[]) => lines.reduce((n, l) => n + Math.abs(l.qty - l.sentQty), 0);
