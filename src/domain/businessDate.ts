/**
 * Timestamps are stored in UTC (ISO strings). The business date is the outlet's trading day in
 * Asia/Kolkata, with a cutoff hour so a sale at 01:30 after a late night still belongs to the previous day.
 */
export const OUTLET_TZ = 'Asia/Kolkata';
export const DEFAULT_CUTOFF_HOUR = 4;

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: OUTLET_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});

export function businessDate(at: Date, cutoffHour = DEFAULT_CUTOFF_HOUR): string {
  const shifted = new Date(at.getTime() - cutoffHour * 3600_000);
  const p = Object.fromEntries(parts.formatToParts(shifted).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: OUTLET_TZ, hour: '2-digit', minute: '2-digit', hour12: true });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: OUTLET_TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
const isoLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: OUTLET_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
/** 2026-12-05 10:42:13 in IST, for exports. */
export const formatIstStamp = (iso: string) => isoLocal.format(new Date(iso));

export function formatBusinessDate(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, day ?? 1)));
}
