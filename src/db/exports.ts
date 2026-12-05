import { formatIstStamp } from '../domain/businessDate';
import { toCsv } from '../domain/csv';
import { toRupeeString } from '../domain/money';
import { getDb } from './db';
import { shiftSummary } from './repo';

/** One row per figure on the close screen. Amounts in rupees with two decimals. */
export async function shiftCsv(shiftId: string): Promise<string> {
  const shift = await getDb().shifts.get(shiftId);
  if (!shift) throw new Error('Shift not found');
  const s = shift.close ?? { ...(await shiftSummary(shiftId)), countedCash: null, variance: null, explanation: '', openIssues: null, closedAt: '', closedBy: '' };
  const rows: (string | number | null)[][] = [
    ['DEMO EXPORT', 'Synthetic data from Counter Demo. Not a real business record.'],
    ['Shift ID', shift.id], ['Business date', shift.businessDate], ['Opened (IST)', formatIstStamp(shift.openedAt)], ['Opened by', shift.openedBy],
    ['Closed (IST)', s.closedAt ? formatIstStamp(s.closedAt) : 'still open'], ['Closed by', s.closedBy || ''],
    ['Opening float', toRupeeString(s.openingFloat)], ['Sales count', s.salesCount], ['Gross sales', toRupeeString(s.grossSales)],
    ['Discounts', toRupeeString(s.discounts)], ['Synthetic tax', toRupeeString(s.tax)], ['Sales total', toRupeeString(s.salesTotal)],
    ['Cash sales', toRupeeString(s.cashSales)], ['UPI confirmed (simulated)', toRupeeString(s.upiConfirmed)],
    ['Refunds count', s.refundsCount], ['Cash refunds', toRupeeString(s.cashRefunds)], ['Net sales', toRupeeString(s.netSales)],
    ['Expected cash', toRupeeString(s.expectedCash)], ['Counted cash', s.countedCash === null ? '' : toRupeeString(s.countedCash)],
    ['Variance', s.variance === null ? '' : toRupeeString(s.variance)], ['Variance explanation', s.explanation],
    ['Voids', s.voidsCount], ['Pending UPI (not counted)', `${s.pendingUpiCount} / ${toRupeeString(s.pendingUpiValue)}`], ['Open issues at close', s.openIssues ?? ''],
  ];
  return toCsv(['Field', 'Value'], rows, [1]);
}

/** Every money event in the shift: sales, tenders (including pending and abandoned), refunds, voids. */
export async function transactionsCsv(shiftId: string): Promise<string> {
  const db = getDb();
  const sales = await db.sales.where('shiftId').equals(shiftId).toArray();
  const tenders = await db.tenders.where('shiftId').equals(shiftId).toArray();
  const refunds = await db.refunds.where('shiftId').equals(shiftId).toArray();
  const voids = await db.orders.where('shiftId').equals(shiftId).filter((o) => o.status === 'voided').toArray();
  const saleById = new Map(sales.map((s) => [s.id, s]));
  type Row = [string, string, string, string, string, string, string, string, string, string, string, string, string];
  const rows: Row[] = [];
  for (const s of sales) {
    rows.push([s.createdAt, formatIstStamp(s.createdAt), 'sale', s.receiptNo, s.token ? String(s.token) : '', toRupeeString(s.totals.total), toRupeeString(s.totals.subtotal), toRupeeString(s.totals.discount), toRupeeString(s.totals.tax), '', s.cashier, s.discount ? `${s.discount.reason} (discount approved by ${s.discount.approvedBy})` : '', s.lines.map((l) => `${l.qty}x ${l.name}`).join('; ')]);
  }
  for (const t of tenders) {
    const sale = t.saleId ? saleById.get(t.saleId) : undefined;
    rows.push([t.createdAt, formatIstStamp(t.createdAt), `tender_${t.method}_${t.status}`, sale?.receiptNo ?? '', '', toRupeeString(t.amount), t.tendered !== undefined ? toRupeeString(t.tendered) : '', t.change !== undefined ? toRupeeString(t.change) : '', '', t.merchantRef ?? '', t.confirmedBy ?? t.createdBy, t.closedReason ?? '', '']);
  }
  for (const r of refunds) rows.push([r.createdAt, formatIstStamp(r.createdAt), 'refund_cash', r.receiptNo, '', toRupeeString(-r.amount), '', '', '', '', r.createdBy, `${r.reason} (approved by ${r.approvedBy})`, '']);
  for (const o of voids) rows.push([o.void?.at ?? o.updatedAt, formatIstStamp(o.void?.at ?? o.updatedAt), 'void_before_payment', '', o.token ? String(o.token) : '', '0.00', '', '', '', '', o.createdBy, `${o.void?.reason} (approved by ${o.void?.approvedBy})`, o.lines.map((l) => `${l.qty}x ${l.name}`).join('; ')]);
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return toCsv(['utc_time', 'ist_time', 'type', 'receipt', 'token', 'amount', 'subtotal_or_tendered', 'discount_or_change', 'tax', 'reference', 'operator', 'approval_or_reason', 'items'], rows, [9, 10, 11, 12]);
}

export function download(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([type.startsWith('text/csv') ? '﻿' + text : text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
