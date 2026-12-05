import { useLiveQuery } from '../../client/live';
import { useRef, useState } from 'react';
import { getDb } from '../../db/db';
import { download, shiftCsv, transactionsCsv } from '../../db/exports';
import * as R from '../../client/api';
import { formatBusinessDate, formatDateTime, formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { formatINR, formatSignedINR, parseRupees } from '../../domain/money';
import type { Shift, ShiftSummary } from '../../domain/types';
import { Icon } from '../components/icons';
import { errorText, toast, useActor } from '../store';

/** One screen to close the day: cash, variance, tenders and every open issue, traceable to its order. */
export function CloseShiftScreen() {
  const data = useLiveQuery(async () => {
    const open = await R.getOpenShift();
    const shifts = await getDb().shifts.orderBy('openedAt').reverse().toArray();
    return { open: open ?? null, last: shifts.find((s) => s.status === 'closed') ?? null, shifts };
  }, []);
  const [viewId, setViewId] = useState<string | null>(null);
  if (!data) return <div className="page" aria-busy="true" />;
  const viewing = viewId ? data.shifts.find((s) => s.id === viewId) : null;
  const shift = viewing ?? data.open ?? data.last;
  return (
    <div className="page">
      <div className="page-h">
        <div><h1>Close shift</h1><p className="sub num">{shift ? `${shift.status === 'open' ? 'Open' : 'Closed'} shift · business date ${formatBusinessDate(shift.businessDate)} · opened ${formatDateTime(shift.openedAt)} by ${shift.openedBy}` : 'No shifts yet.'}</p></div>
        <div className="actions">
          {data.shifts.length > 1 && (
            <select className="input" style={{ width: 'auto' }} value={shift?.id ?? ''} onChange={(e) => setViewId(e.target.value)} aria-label="Choose shift">
              {data.shifts.map((s) => <option key={s.id} value={s.id}>{formatBusinessDate(s.businessDate)} · {formatTime(s.openedAt)} · {s.status}</option>)}
            </select>
          )}
          {shift && <>
            <button type="button" className="btn" onClick={async () => download(`demo-shift-${shift.businessDate}-${shift.id.slice(-6)}.csv`, await shiftCsv(shift.id))} data-testid="export-shift">Export shift CSV</button>
            <button type="button" className="btn" onClick={async () => download(`demo-transactions-${shift.businessDate}-${shift.id.slice(-6)}.csv`, await transactionsCsv(shift.id))} data-testid="export-tx">Export transactions CSV</button>
          </>}
        </div>
      </div>
      {!shift ? <div className="card empty"><b>No shift yet</b><span>Open one from the Register.</span></div> : <ShiftView key={shift.id} shift={shift} />}
    </div>
  );
}

function ShiftView({ shift }: { shift: Shift }) {
  const actor = useActor();
  const live = useLiveQuery(() => R.shiftSummary(shift.id), [shift.id]);
  const issues = useLiveQuery(() => R.openIssuesFor(shift.id), [shift.id]);
  const settings = useLiveQuery(() => R.getSettings(), []);
  const s: ShiftSummary | undefined = shift.close ?? live;
  const [counted, setCounted] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const op = useRef(newId('op'));
  if (!s || !issues) return <div className="card" aria-busy="true" />;
  const closed = shift.status === 'closed' && shift.close;
  const countedP = closed ? shift.close!.countedCash : parseRupees(counted);
  const variance = countedP === null ? null : countedP - s.expectedCash;
  const issueCount = issues.stored.length + issues.pending.length + issues.openOrders.length;
  const pendingHere = issues.pending.filter((t) => t.shiftId === shift.id);
  const blockedByPolicy = !!settings?.pendingBlocksClose && pendingHere.length > 0;
  const close = async () => {
    if (countedP === null) { setErr('Count the drawer and enter the cash.'); return; }
    if (actor.role !== 'manager') { setErr('Switch to the manager role (top right) to close the shift.'); return; }
    setBusy(true); setErr('');
    try { await R.closeShift({ actor }, { shiftId: shift.id, countedCash: countedP, explanation: why, opId: op.current }); toast('Shift closed. Export the CSVs for your records.'); }
    catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  const row = (label: string, value: number, strong = false, testid?: string) => <><dt className={strong ? 'strong' : ''}>{label}</dt><dd className={strong ? 'strong' : ''} data-testid={testid}>{formatINR(value)}</dd></>;
  return (
    <div className="close-grid">
      <div className="stack">
        <section className="card">
          <h2 className="sec-title">Cash drawer</h2>
          <dl className="cashcmp">
            <dt>Opening float</dt><dd>{formatINR(s.openingFloat)}</dd>
            <dt>Cash sales</dt><dd>{s.cashSales ? `+${formatINR(s.cashSales)}` : formatINR(0)}</dd>
            <dt>Cash refunds</dt><dd>{s.cashRefunds ? `−${formatINR(s.cashRefunds)}` : formatINR(0)}</dd>
            <div className="rule" />
            <dt className="big">Expected cash</dt><dd className="big" data-testid="expected-cash">{formatINR(s.expectedCash)}</dd>
            {closed ? <>
              <dt className="big">Counted cash</dt><dd className="big">{formatINR(shift.close!.countedCash)}</dd>
            </> : <>
              <dt className="big"><label htmlFor="counted-cash">Counted cash</label></dt>
              <dd><input id="counted-cash" className="input num" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder="0.00" data-testid="counted" form="close-form" aria-describedby="variance-note" /></dd>
            </>}
            <div className="rule" />
            <dt className="big">Variance</dt>
            <dd><span className={`variance ${variance === null ? '' : variance === 0 ? 'zero' : 'off'}`} aria-live="polite" data-testid="variance">{variance === null ? '—' : formatSignedINR(variance)}</span></dd>
          </dl>
          <p id="variance-note" className={`vnote ${variance === null ? '' : variance === 0 ? 'zero' : 'off'}`} style={{ textAlign: 'right', marginTop: 4 }}>
            {variance === null ? 'Count the drawer and type the total.' : variance === 0 ? 'Balanced: the drawer matches the ledger.' : variance < 0 ? `Short by ${formatINR(-variance)}` : `Over by ${formatINR(variance)}`}
          </p>
          {closed ? (
            <div className="stack" style={{ marginTop: 12, gap: 10 }}>
              {shift.close!.explanation && <p>Explanation: “{shift.close!.explanation}”</p>}
              <div className="banner ok" role="status" data-testid="closed-banner"><Icon name="check" size={18} /><span>Closed {formatDateTime(shift.close!.closedAt)} by {shift.close!.closedBy}. This snapshot won't change; later refunds go to the next open shift and link back to the sale.</span></div>
            </div>
          ) : (
            <form id="close-form" className="stack" style={{ marginTop: 12, gap: 12 }} onSubmit={(e) => { e.preventDefault(); void close(); }}>
              {variance !== null && variance !== 0 && (
                <label className="field"><span>Why is it different? (required)</span>
                  <textarea className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example: ₹50 note given as change twice" data-testid="variance-why" />
                </label>
              )}
              {issueCount > 0 && <div className="banner warn"><Icon name="alert" size={18} /><span>{issueCount} open {issueCount === 1 ? 'issue' : 'issues'} in Needs follow-up. You can close anyway; they stay on the list.</span></div>}
              {err && <p className="err" role="alert">{err}</p>}
              {blockedByPolicy && (
                <div className="banner bad" role="status" data-testid="close-blocked"><Icon name="alert" size={18} />
                  <span>Close is blocked by the outlet's policy: {pendingHere.length} digital payment{pendingHere.length === 1 ? ' is' : 's are'} still pending ({pendingHere.map((t) => formatINR(t.amount)).join(', ')}). Open the order, check its status or close the attempt. The figures above won't change.</span></div>
              )}
              {!blockedByPolicy && pendingHere.length > 0 && <p className="hint" data-testid="close-policy">Policy: pending payments don't block close. They stay outside the totals and carry over in Needs follow-up.</p>}
              <button className="btn primary big wide" disabled={busy || countedP === null || (variance !== 0 && why.trim().length < 4) || blockedByPolicy} data-testid="close-shift">{busy ? 'Closing…' : actor.role === 'manager' ? 'Close shift' : 'Close shift (manager only)'}</button>
              {actor.role !== 'manager' && <p className="hint">Switch to the manager role at the top right to close the shift.</p>}
            </form>
          )}
        </section>
        <section className="card">
          <h2 className="sec-title">Sales and tenders</h2>
          <dl className="kv">
            <dt>Sales</dt><dd>{s.salesCount}</dd>
            {row('Gross sales', s.grossSales)}
            <dt>Discounts</dt><dd>{s.discounts ? `−${formatINR(s.discounts)}` : formatINR(0)}</dd>
            {row('Synthetic tax collected', s.tax)}
            {row('Sales total', s.salesTotal)}
            <div className="sep" />
            {row('Cash (confirmed)', s.cashSales)}
            {row('UPI (staff-confirmed, simulated)', s.upiConfirmed)}
            <dt>Pending UPI, not counted</dt><dd>{s.pendingUpiCount} · {formatINR(s.pendingUpiValue)}</dd>
            <div className="sep" />
            <dt>Refunds</dt><dd>{s.refundsCount} · −{formatINR(s.cashRefunds)}</dd>
            <dt>Voids before payment</dt><dd>{s.voidsCount}</dd>
            {row('Net sales (sales − refunds)', s.netSales, true, 'net-sales')}
          </dl>
        </section>
      </div>
      <section className="card">
        <h2 className="sec-title">Needs follow-up ({issueCount})</h2>
        {issueCount === 0 && <p className="hint" data-testid="no-issues"><Icon name="check" size={16} /> Nothing open. Every tender is confirmed or closed.</p>}
        {issues.pending.map((t) => (
          <div className="issue" key={t.id} data-testid="issue-pending">
            <span className="pill warn">UPI pending</span>
            <span>{formatINR(t.amount)} started {formatTime(t.createdAt)} by {t.createdBy}. Not counted in any total until confirmed.</span>
            <a className="btn sm" href={`#/orders/${t.orderId}`}>Open order</a>
          </div>
        ))}
        {issues.stored.map((i) => <StoredIssue key={i.id} id={i.id} kind={i.kind} message={i.message} orderId={i.orderId} />)}
        {issues.openOrders.map((o) => (
          <div className="issue" key={o.id}>
            <span className="pill info">{o.held ? 'Held' : 'Unpaid'}</span>
            <span>Order {o.token ? `token ${o.token}` : 'without a token'} has items but no payment. Complete or void it.</span>
            <a className="btn sm" href={`#/orders/${o.id}`}>Open order</a>
          </div>
        ))}
        <p className="hint" style={{ marginTop: 10 }}>Every figure here comes from the saved ledger on the server. Pending UPI is shown but never added to totals.</p>
      </section>
    </div>
  );
}

const ISSUE_LABEL: Record<string, string> = {
  possible_duplicate_collection: 'Possible double payment', upi_superseded: 'Check UPI', unmatched_merchant_record: 'Unmatched UPI',
  amount_mismatch: 'Amount mismatch', late_payment: 'Late UPI',
};

function StoredIssue({ id, kind, message, orderId }: { id: string; kind: string; message: string; orderId?: string | undefined }) {
  const actor = useActor();
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <div className="issue" data-testid={`issue-${kind}`}>
      <span className={`pill ${kind === 'possible_duplicate_collection' || kind === 'amount_mismatch' ? 'bad' : 'warn'}`}>{ISSUE_LABEL[kind] ?? 'Check'}</span>
      <span>{message}
        {open && (
          <form style={{ display: 'flex', gap: 6, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); R.resolveIssue({ actor }, id, note).then(() => toast('Marked resolved.')).catch((er) => toast(errorText(er), 'bad')); }}>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you check or do?" aria-label="Resolution note" autoFocus />
            <button className="btn primary sm" disabled={note.trim().length < 3}>Save</button>
          </form>
        )}
      </span>
      <span style={{ display: 'grid', gap: 6 }}>
        {orderId && <a className="btn sm" href={`#/orders/${orderId}`}>Order</a>}
        {!open && <button type="button" className="btn sm" onClick={() => setOpen(true)}>Resolve</button>}
      </span>
    </div>
  );
}
