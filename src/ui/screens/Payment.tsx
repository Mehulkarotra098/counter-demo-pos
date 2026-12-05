import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getDb } from '../../db/db';
import * as R from '../../db/repo';
import { formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { formatINR, parseRupees } from '../../domain/money';
import { liveLines } from '../../domain/order';
import { DEMO_TAX, orderTotals } from '../../domain/tax';
import type { Order, PrintRequest, Sale } from '../../domain/types';
import { printReceipt, Receipt, useReceipt } from '../components/Receipt';
import { Dialog, Money } from '../components/ui';
import { errorText, testHooks, toast, useActor } from '../store';

/** Suggested notes for quick cash entry: exact, then the next round amounts above the total. */
function quickAmounts(total: number) {
  const r = Math.ceil(total / 100) * 100;
  const out = new Set<number>([total]);
  for (const step of [5000, 10000, 50000, 100000, 200000]) out.add(Math.ceil(r / step) * step);
  return [...out].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 4);
}

export function PaymentDialog({ order, onClose, onNewOrder }: { order: Order; onClose: () => void; onNewOrder: () => void }) {
  const actor = useActor();
  const ctx = { actor };
  const totals = useMemo(() => orderTotals(liveLines(order), DEMO_TAX, order.discount), [order]);
  const pending = useLiveQuery(() => getDb().tenders.where('orderId').equals(order.id).filter((t) => t.status === 'pending').first(), [order.id]);
  const [method, setMethod] = useState<'cash' | 'upi'>(order.status === 'awaiting_payment' ? 'upi' : 'cash');
  const [cashText, setCashText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  // One operation ID per attempt: a double-click or a retry sends the same ID and gets the same sale back.
  const opRef = useRef(newId('op'));
  const cash = parseRupees(cashText);
  const change = cash !== null ? cash - totals.total : null;

  useEffect(() => { if (pending) setMethod('upi'); }, [pending]);

  const complete = async (fn: () => Promise<R.CheckoutResult>) => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await fn();
      if (testHooks.enabled() && testHooks.pauseAfterCommit()) await new Promise(() => { /* test: saved, but the confirmation never shows */ });
      setSale(r.sale);
      if (r.alreadySaved) toast(`This order was already paid: ${r.sale.receiptNo}. No second charge was recorded.`, 'warn');
    } catch (e) {
      setErr(R.isQuotaError(e) ? 'The browser is out of storage, so the sale was NOT saved. Export a backup in Settings, free space, then try again.' : errorText(e));
      opRef.current = newId('op');
    } finally { setBusy(false); }
  };

  if (sale) return <SaleDone saleId={sale.id} onClose={onClose} onNewOrder={onNewOrder} />;

  const payCash = () => {
    if (cash === null || cash < totals.total) { setErr(`Enter at least ${formatINR(totals.total)}.`); return; }
    void complete(() => R.checkoutCash(ctx, { orderId: order.id, tendered: cash, opId: opRef.current }));
  };

  return (
    <Dialog title="Review payment" wide onClose={onClose} description={`${order.type === 'dine-in' ? `Dine-in${order.tableLabel ? ` · ${order.tableLabel}` : ''}` : 'Takeaway'}${order.token ? ` · Token ${order.token}` : ''}`}>
      <div className="pay-grid" style={{ margin: '-16px -20px' }}>
        <div className="pay-sum" aria-label="Order summary">
          {liveLines(order).map((l) => (
            <div className="li" key={l.id}>
              <span>{l.qty} × {l.name}{l.variantName ? ` (${l.variantName})` : ''}
                {(l.modifiers.length > 0 || l.note) && <small>{[...l.modifiers.map((m) => m.name), l.note].filter(Boolean).join(' · ')}</small>}
              </span>
              <Money p={(l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0)) * l.qty} />
            </div>
          ))}
          <dl className="kv" style={{ marginTop: 10 }}>
            <div className="sep" />
            <dt>Subtotal</dt><dd>{formatINR(totals.subtotal)}</dd>
            {totals.discount > 0 && <><dt>Discount ({order.discount?.reason})</dt><dd>−{formatINR(totals.discount)}</dd></>}
            <dt>{DEMO_TAX.label}</dt><dd>{formatINR(totals.tax)}</dd>
            <dt className="strong">Total</dt><dd className="strong" data-testid="pay-total">{formatINR(totals.total)}</dd>
          </dl>
          <button className="btn" style={{ marginTop: 14, justifySelf: 'start' }} onClick={onClose} disabled={!!pending}>← Back to order</button>
          {pending && <p className="hint">The order is locked while a UPI payment is pending.</p>}
        </div>
        <div className="pay-side">
          <div className="bigtotal num" aria-live="polite">{formatINR(totals.total)}</div>
          <div className="seg" role="group" aria-label="Payment method">
            <button aria-pressed={method === 'cash'} onClick={() => setMethod('cash')} disabled={!!pending}>Cash</button>
            <button aria-pressed={method === 'upi'} onClick={() => setMethod('upi')}>UPI (simulated)</button>
          </div>
          {method === 'cash' ? (
            <form className="stack" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); payCash(); }}>
              <label className="field"><span>Cash received</span>
                <input className="input num" style={{ fontSize: 22, minHeight: 54 }} inputMode="decimal" value={cashText} autoFocus
                  onChange={(e) => setCashText(e.target.value)} placeholder={formatINR(totals.total)} aria-describedby="change-due" data-testid="cash-input" />
              </label>
              <div className="quick">
                {quickAmounts(totals.total).map((v) => <button type="button" key={v} className="btn" onClick={() => setCashText((v / 100).toFixed(v % 100 ? 2 : 0))}>{v === totals.total ? 'Exact' : formatINR(v).replace('.00', '')}</button>)}
              </div>
              <div id="change-due" className={`change ${change !== null && change < 0 ? 'short' : ''}`} aria-live="polite">
                <span>{change === null ? 'Change due' : change < 0 ? 'Still to pay' : 'Change due'}</span>
                <b className="num" data-testid="change-due">{change === null ? '—' : formatINR(Math.abs(change))}</b>
              </div>
              {err && <p className="err" role="alert">{err}</p>}
              <button type="submit" className="btn primary big wide" disabled={busy || change === null || change < 0} data-testid="complete-cash">
                {busy ? 'Saving sale…' : 'Complete cash sale'}
              </button>
            </form>
          ) : (
            <UpiPanel order={order} total={totals.total} pendingId={pending?.id} busy={busy} err={err} setErr={setErr}
              onConfirm={(tenderId, recId) => complete(() => R.confirmUpi(ctx, { tenderId, merchantRecordId: recId, opId: opRef.current }))}
              onSwitchToCash={() => setMethod('cash')} />
          )}
        </div>
      </div>
    </Dialog>
  );
}

function UpiPanel({ order, total, pendingId, busy, err, setErr, onConfirm, onSwitchToCash }: {
  order: Order; total: number; pendingId: string | undefined; busy: boolean; err: string; setErr: (s: string) => void;
  onConfirm: (tenderId: string, recordId: string) => Promise<void>; onSwitchToCash: () => void;
}) {
  const actor = useActor();
  const ctx = { actor };
  const tender = useLiveQuery(() => (pendingId ? getDb().tenders.get(pendingId) : undefined), [pendingId]);
  const records = useLiveQuery(() => getDb().merchant.filter((r) => !r.matchedTenderId).reverse().sortBy('receivedAt'), []) ?? [];
  const startOp = useRef(newId('op'));
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); } catch (e) { setErr(errorText(e)); } };
  if (!tender) {
    return (
      <div className="stack" style={{ gap: 12 }}>
        <p>Show the outlet's UPI QR and collect <b>{formatINR(total)}</b>. The sale is only saved after you check the payment in the merchant app.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn dark big wide" disabled={busy} onClick={() => run(() => R.startUpi(ctx, { orderId: order.id, opId: startOp.current }))} data-testid="start-upi">Start simulated UPI · {formatINR(total)}</button>
        <p className="hint">Demo: no money moves. Nothing here counts as paid until a staff member confirms it.</p>
      </div>
    );
  }
  const matching = records.filter((r) => r.amount === tender.amount);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="banner warn" role="status"><span className="pill warn"><span className="dot" />Simulated UPI pending</span> {formatINR(tender.amount)} · started {formatTime(tender.createdAt)}</div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div className="qr" aria-label="Placeholder for the outlet's QR code">SIMULATED QR<br />not a real payment code</div>
        <p className="hint">A customer's screenshot or a "payment done" message is not proof. Check the merchant app, then confirm the matching entry below.</p>
      </div>
      <div className="card" style={{ padding: 12 }}>
        <h3 className="sec-title">Merchant app (simulated) · unmatched payments</h3>
        {records.length === 0 && <p className="hint">Nothing received yet.</p>}
        {records.map((r) => (
          <div key={r.id} className="issue" style={{ gridTemplateColumns: '1fr auto' }}>
            <span><b className="num">{formatINR(r.amount)}</b> · ref {r.ref} · {formatTime(r.receivedAt)}{r.amount !== tender.amount && <span className="pill bad" style={{ marginLeft: 6 }}>amount differs</span>}</span>
            <button className="btn primary" disabled={busy || r.amount !== tender.amount} onClick={() => onConfirm(tender.id, r.id)} data-testid="confirm-upi">Confirm received</button>
          </div>
        ))}
        {matching.length === 0 && records.length > 0 && <p className="hint">No entry matches {formatINR(tender.amount)} yet.</p>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="sim">
        <h3>Simulator (demo only): what happens in the customer's UPI app</h3>
        <div className="opts">
          <button className="btn" onClick={() => run(() => R.simulateMerchantPayment(ctx, { tenderId: tender.id, amount: tender.amount }))} data-testid="sim-pay">Customer pays {formatINR(tender.amount)}</button>
          <button className="btn" onClick={() => run(() => R.simulateMerchantPayment(ctx, { tenderId: tender.id, amount: tender.amount - 50 }))}>Pays ₹0.50 less</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => run(() => R.closeUpiAttempt(ctx, { tenderId: tender.id, reason: 'Customer did not pay', switchingToCash: false }))}>Cancel UPI attempt</button>
        <button className="btn" onClick={() => run(async () => { await R.closeUpiAttempt(ctx, { tenderId: tender.id, reason: 'Switched to cash at the counter', switchingToCash: true }); onSwitchToCash(); })} data-testid="upi-to-cash">Take cash instead</button>
      </div>
    </div>
  );
}

function SaleDone({ saleId, onClose, onNewOrder }: { saleId: string; onClose: () => void; onNewOrder: () => void }) {
  const actor = useActor();
  const data = useReceipt(saleId);
  const [width, setWidth] = useState<58 | 80>(80);
  const [printed, setPrinted] = useState<PrintRequest | null>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { R.getSettings().then((s) => setWidth(s.receiptWidth)).catch(() => {}); }, []);
  useEffect(() => { newRef.current?.focus(); }, [data?.sale.id]);
  if (!data) return <Dialog title="Sale saved" onClose={onClose}><p>Loading receipt…</p></Dialog>;
  const { sale, tenders } = data;
  const cash = tenders.find((t) => t.method === 'cash');
  return (
    <Dialog title="Sale saved" wide onClose={() => { onClose(); onNewOrder(); }} footer={<>
      <button className="btn" onClick={() => { onClose(); location.hash = '#/kitchen'; }}>See kitchen queue</button>
      <button ref={newRef} className="btn primary big" onClick={() => { onClose(); onNewOrder(); }} data-testid="new-order">New order</button>
    </>}>
      <div className="receipt-wrap">
        <div className="done">
          <div className="tick" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1f121c" strokeWidth="3"><path d="m5 12 5 5 9-11" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
          <div role="status" aria-live="polite">
            <p style={{ fontSize: 20, fontWeight: 700 }} data-testid="sale-saved">Receipt {sale.receiptNo} saved</p>
            <p className="hint">{sale.token ? `Token ${sale.token} · ` : ''}{formatINR(sale.totals.total)} · stored on this device</p>
          </div>
          {cash && <div className="change" style={{ minWidth: 260 }}><span>Change to give</span><b className="num" data-testid="done-change">{formatINR(cash.change ?? 0)}</b></div>}
          <div className="seg" role="group" aria-label="Receipt width">
            <button aria-pressed={width === 80} onClick={() => setWidth(80)}>80 mm</button>
            <button aria-pressed={width === 58} onClick={() => setWidth(58)}>58 mm</button>
          </div>
          <button className="btn dark" data-testid="print-receipt" onClick={async () => { try { setPrinted(await printReceipt({ actor }, sale.id, width)); } catch (e) { toast(errorText(e), 'bad'); } }}>Print receipt ({width} mm)</button>
          <p className="hint" aria-live="polite" data-testid="print-state">
            {printed ? `Print requested at ${formatTime(printed.requestedAt)}. The sale is saved whether or not paper comes out; reprint from Orders.` : 'Sale saved. No print requested yet.'}
          </p>
        </div>
        <Receipt sale={sale} tenders={tenders} width={width} />
      </div>
    </Dialog>
  );
}
