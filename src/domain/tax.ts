import { allocate, assertPaise, roundDiv, type Paise } from './money';
import type { Discount, OrderLine, SaleLine, SaleTotals, TaxProfile } from './types';

/** The demo's only tax profile. It is synthetic and exists to exercise the arithmetic; it is not a GST setup. */
export const DEMO_TAX: TaxProfile = {
  id: 'demo-5-excl',
  label: 'Synthetic tax 5% (demo only)',
  mode: 'exclusive',
  rateBp: 500,
  synthetic: true,
  effectiveFrom: '2026-01-01',
};

export interface PricedLine {
  key: string;
  unitPrice: Paise;
  /** Sum of modifier charges per unit. */
  modifiersPrice: Paise;
  qty: number;
  rateBp: number;
}

export interface LineResult {
  key: string;
  gross: Paise;
  discount: Paise;
  taxable: Paise;
  tax: Paise;
  total: Paise;
}

export interface Totals extends SaleTotals {
  lines: LineResult[];
}

/** Order discount in paise, never more than the subtotal. */
export function discountAmount(subtotal: Paise, discount?: Pick<Discount, 'kind' | 'value'>): Paise {
  if (!discount || subtotal <= 0) return 0;
  if (discount.kind === 'percent') {
    if (discount.value < 0 || discount.value > 10000) throw new Error('percent discount must be 0–100%');
    return roundDiv(subtotal * discount.value, 10000);
  }
  assertPaise(discount.value, 'discount');
  if (discount.value < 0) throw new Error('discount cannot be negative');
  return Math.min(discount.value, subtotal);
}

/**
 * Rounding order (documented in docs/architecture.md):
 *  1. gross per line = (unit price + modifier charges) × qty
 *  2. the order discount is rounded half-up to paise, then split across lines by largest remainder
 *  3. tax is computed once per tax rate on the discounted amount (half-up to paise), then split across
 *     the lines at that rate by largest remainder, so line taxes always add up to the bill's tax.
 * Exclusive: total = taxable + tax. Inclusive: the price already contains tax; taxable is backed out.
 */
export function computeTotals(lines: PricedLine[], profileMode: TaxProfile['mode'], discount?: Pick<Discount, 'kind' | 'value'>): Totals {
  const live = lines.filter((l) => l.qty > 0);
  const gross = live.map((l) => assertPaise((l.unitPrice + l.modifiersPrice) * l.qty, 'line amount'));
  const subtotal = gross.reduce((a, b) => a + b, 0);
  const discountTotal = discountAmount(subtotal, discount);
  const lineDiscounts = allocate(discountTotal, gross);
  const net = gross.map((g, i) => g - (lineDiscounts[i] ?? 0));

  const tax = new Array<number>(live.length).fill(0);
  const taxable = net.slice();
  const rates = [...new Set(live.map((l) => l.rateBp))];
  for (const rate of rates) {
    const idx = live.map((l, i) => (l.rateBp === rate ? i : -1)).filter((i) => i >= 0);
    const groupNet = idx.reduce((a, i) => a + (net[i] ?? 0), 0);
    if (groupNet === 0 || rate === 0) continue;
    let groupTax: number;
    if (profileMode === 'exclusive') {
      groupTax = roundDiv(groupNet * rate, 10000);
    } else {
      const groupTaxable = roundDiv(groupNet * 10000, 10000 + rate);
      groupTax = groupNet - groupTaxable;
    }
    const parts = allocate(groupTax, idx.map((i) => net[i] ?? 0));
    idx.forEach((lineIndex, k) => {
      tax[lineIndex] = parts[k] ?? 0;
      if (profileMode === 'inclusive') taxable[lineIndex] = (net[lineIndex] ?? 0) - (parts[k] ?? 0);
    });
  }

  const results: LineResult[] = live.map((l, i) => {
    const t = tax[i] ?? 0;
    const tx = taxable[i] ?? 0;
    return { key: l.key, gross: gross[i] ?? 0, discount: lineDiscounts[i] ?? 0, taxable: tx, tax: t, total: tx + t };
  });
  const sum = (k: keyof LineResult) => results.reduce((a, r) => a + (r[k] as number), 0);
  return {
    lines: results,
    subtotal,
    discount: discountTotal,
    taxable: sum('taxable'),
    tax: sum('tax'),
    total: sum('total'),
  };
}

export function pricedLines(lines: OrderLine[], profile: TaxProfile): PricedLine[] {
  return lines.map((l) => ({
    key: l.id,
    unitPrice: l.unitPrice,
    modifiersPrice: l.modifiers.reduce((a, m) => a + m.price, 0),
    qty: l.qty,
    rateBp: profile.rateBp,
  }));
}

export function orderTotals(lines: OrderLine[], profile: TaxProfile, discount?: Discount): Totals {
  return computeTotals(pricedLines(lines, profile), profile.mode, discount);
}

/** Snapshot used on the sale record and receipt. */
export function saleLines(lines: OrderLine[], totals: Totals): SaleLine[] {
  const byKey = new Map(totals.lines.map((r) => [r.key, r]));
  return lines
    .filter((l) => l.qty > 0)
    .map((l) => {
      const r = byKey.get(l.id);
      if (!r) throw new Error(`missing totals for line ${l.id}`);
      return {
        lineId: l.id,
        itemId: l.itemId,
        name: l.name,
        ...(l.variantName ? { variantName: l.variantName } : {}),
        modifiers: l.modifiers.map((m) => ({ ...m })),
        note: l.note,
        qty: l.qty,
        unitPrice: l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0),
        gross: r.gross,
        discount: r.discount,
        taxable: r.taxable,
        tax: r.tax,
        total: r.total,
      };
    });
}

export function changeDue(total: Paise, tendered: Paise): Paise {
  return Math.max(0, tendered - total);
}
