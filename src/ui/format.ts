import { formatPrice } from '../domain/money';

/** ₹950 · ₹45.6K · ₹4.56 L · ₹1.2 Cr: Indian short forms for figures read at a glance (exact values in tables). */
export function compactINR(paise: number): string {
  const r = Math.round(paise / 100);
  const sign = r < 0 ? '\u2212' : '';
  const a = Math.abs(r);
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)} L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}K`;
  return `${sign}${formatPrice(a * 100)}`;
}
const trim = (x: number) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/\.?0+$/, '');

export const compactNum = (n: number) => (n >= 1e5 ? `${trim(n / 1e5)} L` : n >= 1e4 ? `${trim(n / 1e3)}K` : n.toLocaleString('en-IN'));

/** "+12.4%" / "−3.0%" / null when there is nothing to compare with. */
export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return ((cur - prev) / prev) * 100;
}
export const fmtPct = (p: number, digits = 1) => `${p > 0 ? '+' : p < 0 ? '\u2212' : ''}${Math.abs(p).toFixed(digits)}%`;

/** "just now", "4 min ago", "2 h ago", "3 days ago". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
export const istTime = (iso: string) => timeFmt.format(new Date(iso));
const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
/** "Sat, 5 Dec" for a business date "2026-12-05". */
export const dayLabel = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
const shortDay = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' });
export const shortDayLabel = (d: string) => shortDay.format(new Date(`${d}T00:00:00Z`));
export const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;
