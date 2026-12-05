import { useLiveQuery } from '../../client/live';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getDb } from '../../db/db';
import * as R from '../../client/api';
import { formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { formatINR, formatPrice, parseRupees } from '../../domain/money';
import { liveLines } from '../../domain/order';
import { DEMO_TAX, orderTotals } from '../../domain/tax';
import type { Order, PrintRequest, Sale, StatusCheckResult } from '../../domain/types';
import { Icon } from '../components/icons';
import { printReceipt, Receipt, useReceipt } from '../components/Receipt';
import { Dialog, Money } from '../components/ui';
import { announce, errorText, isStorageError, testHooks, toast, useActor, useStatus } from '../store';

/** Tendered-amount shortcuts from the bill: the exact amount, then the next round notes above it. */
export function quickAmounts(total: number) {
  const r = Math.ceil(total / 100) * 100;
  const out = new Set<number>([total]);
  for (const step of [5000, 10000, 50000, 100000, 200000]) out.add(Math.ceil(r / step) * step);
  return [...out].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 4);
}

export function PaymentDialog({ order, onClose, onNewOrder }: { order: Order; onClose: () => void; onNewOrder: () => void }) {
  const actor = useActor();
  const ctx = { actor };
  const status = useStatus();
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
      announce(`Sale saved, receipt ${r.sale.receiptNo}.`);
      if (r.alreadySaved) toast(`This order was already paid: ${r.sale.receiptNo}. No second charge was recorded.`, 'warn');
    } catch (e) {
      setErr(errorText(e));
      // A lost connection keeps the same operation ID, so a retry can't make a second sale even if the first
      // attempt reached the server. A business-rule refusal gets a fresh one.
      if (!isStorageError(e)) opRef.current = newId('op');
    } finally { setBusy(false); }
  };

  if (sale) return <SaleDone saleId={sale.id} onClose={onClose} onNewOrder={onNewOrder} />;

  const payCash = () => {
    if (cash === null || cash < totals.total) { setErr(`Enter at least ${formatINR(totals.total)}.`); return; }
    void complete(() => R.checkoutCash(ctx, { orderId: order.id, tendered: cash, opId: opRef.current }));
  };
  const where = `${order.type === 'dine-in' ? `Dine-in${order.tableLabel ? ` · Table ${order.tableLabel}` : ''}` : 'Takeaway'}${order.token ? ` · Token ${order.token}` : ''}`;

  return (
    <Dialog title="Review payment" variant="wide" onClose={onClose} description={where}>
      <div className="pay" style={{ margin: '-16px -20px' }}>
        <div className="pay-sum" aria-label="Order summary">
          {liveLines(order).map((l) => (
            <div className="li" key={l.id}>
              <span>{l.qty} × {l.name}
                {(l.variantName || l.modifiers.length > 0 || l.note) && <small>{[l.variantName, ...l.modifiers.map((m) => m.name), l.note && `“${l.note}”`].filter(Boolean).join(' · ')}</small>}
              </span>
              <Money p={(l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0)) * l.qty} />
            </div>
          ))}
          <dl className="kv" style={{ marginTop: 8, fontSize: 14 }}>
            <div className="sep" />
            <dt>Subtotal</dt><dd>{formatINR(totals.subtotal)}</dd>
            {totals.discount > 0 && <><dt>Discount ({order.discount?.reason})</dt><dd>−{formatINR(totals.discount)}</dd></>}
            <dt>{DEMO_TAX.label}</dt><dd>{formatINR(totals.tax)}</dd>
            <dt className="strong">Total</dt><dd className="strong">{formatINR(totals.total)}</dd>
          </dl>
          <button type="button" className="btn" style={{ marginTop: 12, justifySelf: 'start' }} onClick={onClose} disabled={!!pending}><Icon name="chevronLeft" />Back to order</button>
          {pending && <p className="hint">The order is locked while a UPI payment is pending.</p>}
        </div>
        <div className="pay-side">
          <div className="due"><span>Amount due</span><strong data-testid="pay-total">{formatINR(totals.total)}</strong></div>
          <div className="seg tenders" role="group" aria-label="Payment method">
            <button type="button" aria-pressed={method === 'cash'} onClick={() => setMethod('cash')} disabled={!!pending}><Icon name="cash" />Cash</button>
            <button type="button" aria-pressed={method === 'upi'} onClick={() => setMethod('upi')}><Icon name="phone" />UPI (simulated)</button>
          </div>
          {method === 'cash' ? (
            <form className="stack" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); payCash(); }}>
              <label className="field cash-in"><span>Cash received</span>
                <input className="input num" inputMode="decimal" value={cashText} data-autofocus onChange={(e) => setCashText(e.target.value)} placeholder="0.00"
                  aria-describedby="change-due" data-testid="cash-input" />
              </label>
              <div className="quick" role="group" aria-label="Tendered amount shortcuts">
                {quickAmounts(totals.total).map((v) => (
                  <button type="button" key={v} className="btn" onClick={() => setCashText((v / 100).toFixed(v % 100 ? 2 : 0))}>
                    {v === totals.total ? <>Exact amount<small className="num">{formatINR(v)}</small></> : <span className="num">{formatPrice(v)}</span>}
                  </button>
                ))}
              </div>
              <div id="change-due" className={`change ${change === null ? '' : change < 0 ? 'short' : 'ok'}`} aria-live="polite">
                <span>{change !== null && change < 0 ? 'Still to pay' : 'Change due'}</span>
                <b className="num" data-testid="change-due">{change === null ? '—' : formatINR(Math.abs(change))}</b>
              </div>
              {err && <p className="err" role="alert">{err}</p>}
              {status.storageError && <p className="err" role="alert">The last save did not reach the server, so the sale can't be recorded yet. Close this and choose Check connection.</p>}
              <button type="submit" className="btn primary big wide" disabled={busy || change === null || change < 0 || !!status.storageError} data-testid="complete-cash">
                {busy ? 'Saving sale…' : <>Confirm cash · <span className="num">{formatINR(totals.total)}</span></>}
              </button>
            </form>
          ) : (
            <UpiPanel order={order} total={totals.total} pendingId={pending?.id} busy={busy} err={err} setErr={setErr}
              onConfirm={(tenderId, recId) => complete(() => R.confirmUpi(ctx, { tenderId, merchantRecordId: recId, opId: opRef.current }))}
              onCheck={async (tenderId) => {
                const r = await R.checkPaymentStatus(ctx, { tenderId, online: navigator.onLine, opId: newId('op') });
                if (r.result === 'confirmed' && r.sale) { setSale(r.sale); announce(`Payment confirmed. Sale saved, receipt ${r.sale.receiptNo}.`); }
                else announce(r.message);
                return r;
              }}
              onHold={() => { R.holdOrder(ctx, order.id).then(() => { toast('Order set aside with its UPI payment pending. Find it under Held.'); onClose(); }).catch((e) => setErr(errorText(e))); }}
              onSwitchToCash={() => setMethod('cash')} />
          )}
        </div>
      </div>
    </Dialog>
  );
}

const CHECK_TEXT: Record<StatusCheckResult, string> = {
  pending: 'provider says pending',
  unreachable: "can't reach the payment provider (no connection)",
  no_answer: 'no answer from the provider',
  amount_mismatch: 'provider reports a different amount, not confirmed',
  confirmed: 'confirmed',
  failed: 'failed',
  expired: 'expired',
};

function UpiPanel({ order, total, pendingId, busy, err, setErr, onConfirm, onCheck, onSwitchToCash, onHold }: {
  order: Order; total: number; pendingId: string | undefined; busy: boolean; err: string; setErr: (s: string) => void;
  onConfirm: (tenderId: string, recordId: string) => Promise<void>; onCheck: (tenderId: string) => Promise<R.StatusCheck | null>;
  onSwitchToCash: () => void; onHold: () => void;
}) {
  const actor = useActor();
  const ctx = { actor };
  const tender = useLiveQuery(() => (pendingId ? getDb().tenders.get(pendingId) : undefined), [pendingId]);
  const lastClosed = useLiveQuery(() => getDb().tenders.where('orderId').equals(order.id).filter((t) => t.method === 'upi_sim' && (t.status === 'failed' || t.status === 'expired' || t.status === 'cancelled')).reverse().sortBy('createdAt').then((x) => x[0]), [order.id]);
  const records = useLiveQuery(() => getDb().merchant.filter((r) => !r.matchedTenderId && (r.kind ?? 'success') === 'success').reverse().sortBy('receivedAt'), []) ?? [];
  const startOp = useRef(newId('op'));
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); } catch (e) { setErr(errorText(e)); } };
  const sim = (event: R.ProviderSimEvent) => run(() => R.simulateProviderEvent(ctx, { tenderId: tender!.id, event }));
  if (!tender) {
    return (
      <div className="upi-state">
        {lastClosed && lastClosed.status !== 'cancelled' && (
          <div className="banner bad" role="status" data-testid="upi-last-outcome"><Icon name="alert" size={18} />
            <span>Last attempt {lastClosed.providerRef ?? ''} {lastClosed.status === 'failed' ? 'failed' : 'expired'}{lastClosed.lastCheckAt ? ` (${formatTime(lastClosed.lastCheckAt)})` : ''}. Nothing was collected. Start a new attempt or take cash.</span></div>
        )}
        <p>Show the order's QR and collect <b className="num">{formatINR(total)}</b>. The sale is saved only when the payment provider confirms it, or a staff member matches it in the merchant app.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="btn primary big wide" disabled={busy} onClick={() => run(async () => { await R.startUpi(ctx, { orderId: order.id, opId: startOp.current }); startOp.current = newId('op'); setMsg(''); })} data-testid="start-upi">
          {lastClosed ? 'Start a new UPI attempt' : 'Start simulated UPI'} · <span className="num">{formatINR(total)}</span>
        </button>
        <p className="hint">Simulation only: no money moves and no real provider is contacted.</p>
      </div>
    );
  }
  const matching = records.filter((r) => r.amount === tender.amount);
  const last = tender.lastCheckResult;
  return (
    <div className="upi-state">
      <div className="banner warn" role="status" data-testid="upi-pending"><Icon name="alert" size={18} />
        <span>Payment pending · simulated UPI · <span className="num">{formatINR(tender.amount)}</span> · ref {tender.providerRef ?? tender.id.slice(-8)} · started {formatTime(tender.createdAt)}</span></div>
      <p className="hint" style={{ color: 'var(--ink)', fontWeight: 600 }}>Payment is still pending. Check status before collecting again. A customer's screenshot or success screen is not proof.</p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div className="qr" aria-label={`Placeholder for the dynamic QR of ${tender.providerRef ?? 'this order'}`}>Simulated QR<br />{tender.providerRef}<br />{formatINR(tender.amount)}</div>
        <div className="stack" style={{ gap: 8, flex: 1 }}>
          <button type="button" className="btn primary big wide" disabled={checking || busy} data-testid="check-status"
            onClick={async () => { setChecking(true); setErr(''); try { const r = await onCheck(tender.id); if (r) setMsg(r.message); } catch (e) { setErr(errorText(e)); } finally { setChecking(false); } }}>
            {checking ? 'Checking…' : 'Check payment status'}
          </button>
          <p className="hint" aria-live="polite" data-testid="upi-last-check">
            {tender.lastCheckAt ? `Last checked ${formatTime(tender.lastCheckAt)}: ${CHECK_TEXT[last ?? 'pending']}.` : 'Not checked yet.'}{tender.checks ? ` ${tender.checks} ${tender.checks === 1 ? 'check' : 'checks'} so far.` : ''}
          </p>
          {msg && <p className="hint" style={{ color: 'var(--ink)' }}>{msg}</p>}
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn" onClick={onHold} data-testid="upi-hold"><Icon name="hold" size={18} />Serve next customer</button>
        <button type="button" className="btn" onClick={() => run(async () => { await R.closeUpiAttempt(ctx, { tenderId: tender.id, reason: 'Switched to cash at the counter', switchingToCash: true }); onSwitchToCash(); })} data-testid="upi-to-cash">Take cash instead</button>
        <button type="button" className="btn" onClick={() => run(() => R.closeUpiAttempt(ctx, { tenderId: tender.id, reason: 'Customer did not pay', switchingToCash: false }))}>Cancel attempt</button>
      </div>
      <details className="card merchant" style={{ padding: '8px 12px' }} open={records.length > 0}>
        <summary className="sec-title" style={{ margin: '4px 0', cursor: 'pointer' }}>Staff check in the merchant app (simulated)</summary>
        <p className="hint" style={{ padding: '4px 0' }}>For outlets without a provider connection: match the entry for exactly {formatINR(tender.amount)}. This is recorded as staff-verified.</p>
        {records.length === 0 && <p className="hint" style={{ padding: '6px 0' }}>Nothing received yet. The order stays at Payment pending.</p>}
        {records.map((r) => (
          <div key={r.id} className="row">
            <span><b className="num">{formatINR(r.amount)}</b> · ref {r.ref} · {formatTime(r.receivedAt)}{r.amount !== tender.amount && <span className="pill bad" style={{ marginLeft: 6 }}>Amount differs</span>}</span>
            <button type="button" className="btn" disabled={busy || r.amount !== tender.amount} onClick={() => onConfirm(tender.id, r.id)} data-testid="confirm-upi">Confirm received</button>
          </div>
        ))}
        {matching.length === 0 && records.length > 0 && <p className="hint" style={{ padding: '6px 0' }}>No entry matches {formatINR(tender.amount)} yet.</p>}
      </details>
      <div className="sim">
        <h3>Simulator, demo only: what the customer's app and the provider do</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn sm" onClick={() => run(() => R.simulateMerchantPayment(ctx, { tenderId: tender.id, amount: tender.amount }))} data-testid="sim-pay">Customer pays <span className="num">{formatINR(tender.amount)}</span></button>
          <button type="button" className="btn sm" onClick={() => run(() => R.simulateMerchantPayment(ctx, { tenderId: tender.id, amount: tender.amount - 50 }))} data-testid="sim-short">Pays ₹0.50 less</button>
          <button type="button" className="btn sm" onClick={() => void sim('failure')} data-testid="sim-fail">Payment fails</button>
          <button type="button" className="btn sm" onClick={() => void sim('expired')} data-testid="sim-expire">QR expires</button>
          <button type="button" className="btn sm" onClick={() => void sim('no_answer')} data-testid="sim-timeout">Provider doesn't answer</button>
          <button type="button" className="btn sm" onClick={() => void sim('duplicate_success')} data-testid="sim-dup">Success sent twice</button>
        </div>
      </div>
    </div>
  );
}

function SaleDone({ saleId, onClose, onNewOrder }: { saleId: string; onClose: () => void; onNewOrder: () => void }) {
  const actor = useActor();
  const data = useReceipt(saleId);
  const [width, setWidth] = useState<58 | 80>(80);
  const [printed, setPrinted] = useState<PrintRequest | null>(null);
  const [printErr, setPrintErr] = useState('');
  const newRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { R.getSettings().then((s) => setWidth(s.receiptWidth)).catch(() => {}); }, []);
  useEffect(() => { newRef.current?.focus(); }, [data?.sale.id]);
  if (!data) return <Dialog title="Sale saved" onClose={onClose}><p>Loading receipt…</p></Dialog>;
  const { sale, tenders } = data;
  const cash = tenders.find((t) => t.method === 'cash');
  const upi = tenders.find((t) => t.method === 'upi_sim');
  const print = async () => {
    setPrintErr('');
    try { setPrinted(await printReceipt({ actor }, sale.id, width)); }
    catch (e) { setPrintErr(errorText(e)); }
  };
  return (
    <Dialog title="Sale saved" variant="wide" onClose={() => { onClose(); onNewOrder(); }} footer={<>
      <button type="button" className="btn" onClick={() => { onClose(); location.hash = '#/kitchen'; }}><Icon name="kitchen" />See kitchen queue</button>
      <button type="button" ref={newRef} className="btn primary big" onClick={() => { onClose(); onNewOrder(); }} data-testid="new-order"><Icon name="plus" />New order</button>
    </>}>
      <div className="receipt-wrap">
        <div className="done">
          <div className="done-head">
            <span className="tick" aria-hidden="true"><Icon name="check" size={26} /></span>
            <div role="status" aria-live="polite">
              <p style={{ fontSize: 20, fontWeight: 700 }} data-testid="sale-saved">Receipt {sale.receiptNo} saved</p>
              <p className="hint">{sale.token ? `Token ${sale.token} · ` : ''}<span className="num">{formatINR(sale.totals.total)}</span> · saved to the server</p>
            </div>
          </div>
          {cash && <div className="change ok"><span>Change to give</span><b className="num" data-testid="done-change">{formatINR(cash.change ?? 0)}</b></div>}
          {upi && <div className="change ok"><span>UPI received (simulated, staff-confirmed)</span><b className="num">{formatINR(upi.amount)}</b></div>}
          <div className="print-row">
            <div className="seg" role="group" aria-label="Receipt width">
              <button type="button" aria-pressed={width === 80} onClick={() => setWidth(80)}>80 mm</button>
              <button type="button" aria-pressed={width === 58} onClick={() => setWidth(58)}>58 mm</button>
            </div>
            <button type="button" className="btn" data-testid="print-receipt" onClick={() => void print()}><Icon name="printer" />{printed ? 'Print again' : 'Print receipt'}</button>
          </div>
          <p className="hint" aria-live="polite" data-testid="print-state">
            {printed ? `Print requested at ${formatTime(printed.requestedAt)} (${printed.width} mm${printed.duplicate ? `, duplicate copy ${printed.copy}` : ''}). The sale is saved either way. If no paper came out, use Print again.`
              : 'Not printed yet. The sale is already saved.'}
          </p>
          {printErr && <div className="banner bad" role="alert" data-testid="print-error"><Icon name="alert" size={18} /><span>Sale saved, but printing needs attention: {printErr} Try Print again, or reprint later from Orders.</span></div>}
        </div>
        <Receipt sale={sale} tenders={tenders} width={width} />
      </div>
    </Dialog>
  );
}
