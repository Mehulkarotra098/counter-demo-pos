import { useLiveQuery } from '../../client/live';
import { useSyncExternalStore } from 'react';
import { getDb } from '../../db/db';
import { recordPrint, type Ctx } from '../../client/api';
import { formatDateTime } from '../../domain/businessDate';
import { formatINR } from '../../domain/money';
import type { Refund, Sale, Tender } from '../../domain/types';
import { PrintRoot } from './ui';

/** A thermal receipt preview. 80 mm ≈ 48 characters, 58 mm ≈ 32; widths are scaled to match. */
export function Receipt({ sale, tenders, refund, width, copy = 1 }: { sale: Sale; tenders: Tender[]; refund?: Refund | undefined; width: 58 | 80; copy?: number }) {
  const r = (label: string, value: string, bold = false) => (
    <div className={`r ${bold ? 'b' : ''}`}><span>{label}</span><span>{value}</span></div>
  );
  return (
    <div className={`receipt w${width}`} aria-label={`Receipt ${sale.receiptNo}, ${width} millimetre preview`}>
      <div className="demo">DEMO RECEIPT · NOT A TAX INVOICE</div>
      {copy > 1 && <div className="dup">DUPLICATE · COPY {copy}</div>}
      <div className="c b">Demo Café, Mumbai</div>
      <div className="c">Synthetic data for the Counter demo</div>
      <div className="hr" />
      {r('Receipt', sale.receiptNo)}
      {r(sale.orderType === 'dine-in' ? `Dine-in ${sale.tableLabel ? `· ${sale.tableLabel}` : ''}` : 'Takeaway', sale.token ? `Token ${sale.token}` : '')}
      {r(formatDateTime(sale.createdAt), '')}
      {r('Cashier', sale.cashier.replace(/ \(demo.*\)/, ''))}
      <div className="hr" />
      {sale.lines.map((l) => (
        <div key={l.lineId} style={{ marginBottom: 3 }}>
          {r(`${l.qty} × ${l.name}${l.variantName ? ` (${l.variantName})` : ''}`, formatINR(l.gross).replace('₹', ''))}
          {l.modifiers.map((m) => <div key={m.id}>&nbsp;&nbsp;+ {m.name}{m.price ? ` ${formatINR(m.price)}` : ''}</div>)}
          {l.note && <div>&nbsp;&nbsp;Note: {l.note}</div>}
          {l.qty > 1 && <div>&nbsp;&nbsp;@ {formatINR(l.unitPrice)}</div>}
        </div>
      ))}
      <div className="hr" />
      {r('Subtotal', formatINR(sale.totals.subtotal))}
      {sale.totals.discount > 0 && r(`Discount${sale.discount?.kind === 'percent' ? ` ${sale.discount.value / 100}%` : ''}`, `-${formatINR(sale.totals.discount)}`)}
      {r(`Synthetic tax ${sale.tax.rateBp / 100}%`, formatINR(sale.totals.tax))}
      {r('TOTAL', formatINR(sale.totals.total), true)}
      <div className="hr" />
      {tenders.map((t) => (
        <div key={t.id}>
          {t.method === 'cash'
            ? <>{r('Cash received', formatINR(t.tendered ?? t.amount))}{r('Change', formatINR(t.change ?? 0))}</>
            : r(`UPI (simulated, ${t.verifiedBy === 'provider_status' ? 'provider-verified' : 'staff-verified'})`, formatINR(t.amount))}
          {t.providerRef && <div>&nbsp;&nbsp;Order ref {t.providerRef}</div>}
          {t.merchantRef && <div>&nbsp;&nbsp;Payment ref {t.merchantRef}</div>}
        </div>
      ))}
      {refund && <><div className="hr" />{r('REFUNDED (cash)', `-${formatINR(refund.amount)}`, true)}<div>Reason: {refund.reason}</div></>}
      <div className="hr" />
      <div className="c">No GSTIN, FSSAI or invoice number is shown because this is not a real bill.</div>
      <div className="hr" />
      <div className="rcpt-foot"><ReceiptMark /><span>Billed with Counter (demo)</span></div>
    </div>
  );
}

/**
 * One-bit product mark for thermal paper: pure black and white, no greys, so it prints the same at 58 and 80 mm.
 * The merchant's own identity stays in text at the top of the receipt; this only credits the software.
 */
function ReceiptMark() {
  return (
    <svg className="rcpt-mark" data-testid="receipt-mark" width="16" height="16" viewBox="0 0 32 32" role="img" aria-label="Counter">
      <rect width="32" height="32" rx="6" fill="#000" />
      <path d="M10 7.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" fill="#fff" />
      <path d="M13 12.5h6M13 16h6M13 19.5h3.5" stroke="#000" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

// ---------- print: intent first, then the browser dialog ----------
type Job = { sale: Sale; tenders: Tender[]; refund?: Refund | undefined; width: 58 | 80; copy: number } | null;
let job: Job = null;
const listeners = new Set<() => void>();
const setJob = (j: Job) => { job = j; listeners.forEach((l) => l()); };

export async function loadReceipt(saleId: string) {
  const db = getDb();
  const sale = await db.sales.get(saleId);
  if (!sale) throw new Error('Sale not found.');
  const tenders = (await db.tenders.bulkGet(sale.tenderIds)).filter((t): t is Tender => !!t);
  const refund = await db.refunds.where('saleId').equals(sale.id).first();
  return { sale, tenders, refund };
}

/**
 * Records "print requested" in the ledger, then opens the browser print dialog. The browser can't tell us
 * whether paper came out, so the app never says "printed". Cancelling the dialog changes nothing else.
 */
export async function printReceipt(ctx: Ctx, saleId: string, width: 58 | 80) {
  const data = await loadReceipt(saleId);
  const req = await recordPrint(ctx, saleId, width);
  setJob({ ...data, width, copy: req.copy });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try { window.print(); } finally { setTimeout(() => setJob(null), 300); }
  return req;
}

export function PrintHost() {
  const j = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => job);
  if (!j) return null;
  return <PrintRoot><Receipt sale={j.sale} tenders={j.tenders} refund={j.refund} width={j.width} copy={j.copy} /></PrintRoot>;
}

/** Live receipt data for previews. */
export function useReceipt(saleId: string | undefined) {
  return useLiveQuery(async () => (saleId ? loadReceipt(saleId).catch(() => null) : null), [saleId]);
}
