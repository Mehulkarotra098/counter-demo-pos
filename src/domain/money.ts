/** Money is always an integer number of paise (1 rupee = 100 paise). Never store rupees as floats. */
export type Paise = number;

export function assertPaise(value: number, label = 'amount'): Paise {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be a whole number of paise, got ${value}`);
  return value;
}

/** Half-up integer division for non-negative integers: roundDiv(5, 2) = 3. */
export function roundDiv(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new Error('denominator must be positive');
  if (numerator < 0) throw new Error('roundDiv expects a non-negative numerator');
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

/**
 * Split `total` across `weights` in proportion, using the largest-remainder method.
 * The parts always add up to `total`. Ties go to the earlier index, so the result is deterministic.
 */
export function allocate(total: number, weights: number[]): number[] {
  assertPaise(total, 'total');
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total === 0 || weights.length === 0) return weights.map(() => 0);
  if (sum <= 0) throw new Error('cannot allocate a non-zero amount over zero weights');
  const base = weights.map((w) => Math.floor((total * w) / sum));
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, rem: (total * w) % sum }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i] = (base[i] ?? 0) + 1;
    left -= 1;
  }
  return base;
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** ₹430.50 · ₹1,23,456.00 (Indian digit grouping). */
export function formatINR(paise: Paise): string {
  // A real minus sign (U+2212), not a hyphen, so negative amounts read the same everywhere on screen.
  return paise < 0 ? `\u2212${inr.format(-paise / 100)}` : inr.format(paise / 100);
}

/** +₹10.00 / −₹10.00 / ₹0.00, for variances and adjustments. */
export function formatSignedINR(paise: Paise): string {
  return paise > 0 ? `+${formatINR(paise)}` : formatINR(paise);
}

/** Menu prices: ₹30 when whole, ₹30.50 otherwise. */
export function formatPrice(paise: Paise): string {
  return paise % 100 === 0 ? inrWhole.format(paise / 100) : inr.format(paise / 100);
}

/** Plain number for CSV exports: 430.50 (no currency sign, no grouping). */
export function toRupeeString(paise: Paise): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Parses what a cashier types: "500", "500.5", "₹1,000.50". Returns null when it isn't a valid amount. */
export function parseRupees(input: string): Paise | null {
  const s = input.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const value = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(value) ? value : null;
}
