import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { getDb } from '../../db/db';
import * as R from '../../db/repo';
import { formatBusinessDate, formatDateTime, formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { formatINR } from '../../domain/money';
import { liveLines } from '../../domain/order';
import { normalize } from '../../domain/search';
import { DEMO_TAX, orderTotals } from '../../domain/tax';
import type { Order } from '../../domain/types';
import { printReceipt, Receipt } from '../components/Receipt';
import { ApprovalDialog } from '../components/ui';
import { errorText, toast, useActor } from '../store';

type Filter = 'all' | 'open' | 'held' | 'awaiting_payment' | 'completed' | 'refunded' | 'voided';
const FILTERS: [Filter, string][] = [['all', 'All'], ['open', 'Open'], ['held', 'Held'], ['awaiting_payment', 'Payment pending'], ['completed', 'Paid'], ['refunded', 'Refunded'], ['voided', 'Voided']];

export function OrdersScreen({ selectedId }: { selectedId?: string | undefined }) {
  const data = useLiveQuery(async () => {
    const db = getDb();
    const [orders, sales, refunds] = await Promise.all([db.orders.orderBy('updatedAt').reverse().toArray(), db.sales.toArray(), db.refunds.toArray()]);
    return { orders: orders.filter((o) => o.lines.length > 0 || o.status !== 'draft'), sales: new Map(sales.map((s) => [s.orderId, s])), refunded: new Set(refunds.map((r) => r.saleId)) };
  }, []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [date, setDate] = useState('all');
  const dates = useMemo(() => [...new Set((data?.orders ?? []).map((o) => o.businessDate ?? data?.sales.get(o.id)?.businessDate).filter(Boolean) as string[])].sort().reverse(), [data]);
  if (!data) return <div className="page" aria-busy="true" />;
  const statusOf = (o: Order): Filter => {
    const s = data.sales.get(o.id);
    if (s && data.refunded.has(s.id)) return 'refunded';
    if (o.status === 'completed') return 'completed';
    if (o.status === 'voided') return 'voided';
    if (o.status === 'awaiting_payment') return 'awaiting_payment';
    return o.held ? 'held' : 'open';
  };
  const n = normalize(q);
  const rows = data.orders.filter((o) => {
    const st = statusOf(o);
    if (filter !== 'all' && st !== filter) return false;
    const bd = o.businessDate ?? data.sales.get(o.id)?.businessDate;
    if (date !== 'all' && bd !== date) return false;
    if (!n) return true;
    const sale = data.sales.get(o.id);
    const hay = normalize([sale?.receiptNo, o.token ? `token ${o.token}` : '', String(o.token ?? ''), o.tableLabel, ...o.lines.map((l) => l.name)].join(' '));
    return hay.includes(n);
  });
  const selected = data.orders.find((o) => o.id === selectedId);
  return (
    <div className="page">
      <div className="page-h">
        <div><h1>Orders</h1><p className="sub">Search by receipt number, token, table or item. Select an order to reprint, refund, void or resume it.</p></div>
      </div>
      <div className="split">
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="filters" style={{ padding: '12px 12px 0' }}>
            <input className="input" style={{ maxWidth: 260 }} placeholder="Receipt, token, item…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" data-testid="orders-search" />
            <select className="input" style={{ width: 'auto' }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Business date">
              <option value="all">All dates</option>
              {dates.map((d) => <option key={d} value={d}>{formatBusinessDate(d)}</option>)}
            </select>
          </div>
          <div className="filters" style={{ padding: '0 12px' }} role="group" aria-label="Status">
            {FILTERS.map(([f, label]) => <button key={f} className="opt" style={{ minHeight: 36 }} aria-pressed={filter === f} onClick={() => setFilter(f)}>{label}</button>)}
          </div>
          <div style={{ maxHeight: 'calc(100vh - 290px)', overflow: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Time</th><th>Receipt / token</th><th>Items</th><th>Status</th><th className="n">Total</th></tr></thead>
              <tbody>
                {rows.map((o) => {
                  const sale = data.sales.get(o.id);
                  const st = statusOf(o);
                  return (
                    <tr key={o.id} className={o.id === selectedId ? 'sel' : ''} onClick={() => { location.hash = `#/orders/${o.id}`; }} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') location.hash = `#/orders/${o.id}`; }}>
                      <td className="num">{formatTime(sale?.createdAt ?? o.updatedAt)}<br /><span className="hint">{formatBusinessDate(sale?.businessDate ?? o.businessDate ?? o.createdAt.slice(0, 10))}</span></td>
                      <td><b>{sale?.receiptNo ?? '—'}</b><br /><span className="hint">{o.token ? `Token ${o.token}` : 'No token'}{o.tableLabel ? ` · ${o.tableLabel}` : ''}</span></td>
                      <td>{liveLines(o).map((l) => `${l.qty}× ${l.name}`).join(', ') || '—'}</td>
                      <td><StatusPill st={st} /></td>
                      <td className="n num">{formatINR(sale?.totals.total ?? orderTotals(liveLines(o), DEMO_TAX, o.discount).total)}</td>
                    </tr>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan={5}><div className="empty"><b>No orders match.</b><span>Clear the search or pick another status.</span></div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        {selected ? <OrderDetail order={selected} status={statusOf(selected)} /> : <div className="card empty"><b>Select an order</b><span>Its receipt, kitchen tickets, payments and audit trail show here.</span></div>}
      </div>
    </div>
  );
}

function StatusPill({ st }: { st: Filter }) {
  const map: Record<Filter, [string, string]> = {
    all: ['', ''], open: ['Open', ''], held: ['Held', 'warn'], awaiting_payment: ['Payment pending', 'warn'], completed: ['Paid', 'ok'], refunded: ['Refunded', 'bad'], voided: ['Voided', 'bad'],
  };
  const [label, tone] = map[st];
  return <span className={`pill ${tone}`}>{label}</span>;
}

function OrderDetail({ order, status }: { order: Order; status: Filter }) {
  const actor = useActor();
  const ctx = { actor };
  const d = useLiveQuery(async () => {
    const db = getDb();
    const sale = await db.sales.where('orderId').equals(order.id).first();
    const tenders = await db.tenders.where('orderId').equals(order.id).toArray();
    const refund = sale ? await db.refunds.where('saleId').equals(sale.id).first() : undefined;
    const tickets = await db.tickets.where('orderId').equals(order.id).sortBy('createdAt');
    const prints = sale ? await db.prints.where('saleId').equals(sale.id).sortBy('requestedAt') : [];
    const ids = [order.id, sale?.id, refund?.id, ...tenders.map((t) => t.id), ...tickets.map((t) => t.id), ...prints.map((p) => p.id)].filter(Boolean) as string[];
    const trail = (await db.audit.where('entityId').anyOf(ids).toArray()).sort((a, b) => a.at.localeCompare(b.at));
    return { sale, tenders, refund, tickets, prints, trail };
  }, [order.id, order.updatedAt]);
  const [width, setWidth] = useState<58 | 80>(80);
  const [refunding, setRefunding] = useState(false);
  const [voiding, setVoiding] = useState(false);
  if (!d) return <div className="card" aria-busy="true" />;
  const { sale, tenders, refund, tickets, prints, trail } = d;
  const paidTenders = sale ? tenders.filter((t) => sale.tenderIds.includes(t.id)) : [];
  const cashOnly = paidTenders.length > 0 && paidTenders.every((t) => t.method === 'cash');
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast(errorText(e), 'bad'));
  return (
    <div className="card stack" data-testid="order-detail">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 20 }}>{sale ? sale.receiptNo : order.token ? `Token ${order.token}` : 'Draft order'}</h2>
        <StatusPill st={status} />
        <span className="hint">{order.type === 'dine-in' ? `Dine-in ${order.tableLabel}` : 'Takeaway'}{order.token ? ` · Token ${order.token}` : ''}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(status === 'open' || status === 'held' || status === 'awaiting_payment') && (
          <button className="btn primary" onClick={() => run(async () => { await R.resumeOrder(ctx, order.id); location.hash = '#/register'; })}>{status === 'awaiting_payment' ? 'Recover payment' : 'Resume at register'}</button>
        )}
        {sale && <>
          <div className="seg" role="group" aria-label="Receipt width"><button aria-pressed={width === 80} onClick={() => setWidth(80)}>80 mm</button><button aria-pressed={width === 58} onClick={() => setWidth(58)}>58 mm</button></div>
          <button className="btn dark" onClick={() => run(() => printReceipt(ctx, sale.id, width).then((p) => toast(`Print requested (${p.duplicate ? `duplicate #${p.copy}` : 'first copy'}).`)))} data-testid="reprint">{prints.length ? 'Reprint (duplicate)' : 'Print receipt'}</button>
          {!refund && <button className="btn danger" disabled={!cashOnly} title={cashOnly ? undefined : 'UPI refunds happen in the merchant app; not in this demo'} onClick={() => setRefunding(true)} data-testid="refund">Refund in full</button>}
        </>}
        {(status === 'open' || status === 'held') && <button className="btn danger" onClick={() => setVoiding(true)}>Void</button>}
      </div>
      {order.void && <div className="banner bad">Voided {formatDateTime(order.void.at)} by {order.void.approvedBy}: {order.void.reason}</div>}
      {refund && <div className="banner bad" data-testid="refund-banner">Refunded {formatINR(refund.amount)} cash on {formatDateTime(refund.createdAt)}, approved by {refund.approvedBy}: {refund.reason}. The original sale is unchanged.</div>}
      {tenders.filter((t) => t.status !== 'confirmed').map((t) => (
        <div key={t.id} className={`banner ${t.status === 'pending' ? 'warn' : ''}`} style={t.status === 'pending' ? undefined : { background: 'var(--plum-soft)' }}>
          {t.method === 'upi_sim' ? 'Simulated UPI' : 'Cash'} {formatINR(t.amount)} · {t.status === 'pending' ? 'pending: confirm or cancel it' : `${t.status}${t.closedReason ? `: ${t.closedReason}` : ''}`}
          {t.method === 'upi_sim' && t.status !== 'pending' && t.status !== 'confirmed' && (
            <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => run(() => R.simulateMerchantPayment(ctx, { tenderId: t.id, amount: t.amount }).then(() => toast('Simulated late UPI received. See Close shift → Needs follow-up.', 'warn')))} data-testid="sim-late-upi">Simulator: late UPI arrives</button>
          )}
        </div>
      ))}
      {sale ? <Receipt sale={sale} tenders={paidTenders} refund={refund} width={width} /> : (
        <dl className="kv">
          {liveLines(order).map((l) => <div key={l.id} style={{ display: 'contents' }}><dt>{l.qty}× {l.name}{l.note ? ` (“${l.note}”)` : ''}</dt><dd>{formatINR((l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0)) * l.qty)}</dd></div>)}
          <div className="sep" /><dt className="strong">Total</dt><dd className="strong">{formatINR(orderTotals(liveLines(order), DEMO_TAX, order.discount).total)}</dd>
        </dl>
      )}
      <section>
        <h3 className="sec-title">Kitchen tickets</h3>
        {tickets.length === 0 ? <p className="hint">Not sent to the kitchen.</p> : (
          <ul className="timeline">{tickets.map((t) => <li key={t.id}><time>{formatTime(t.createdAt)}</time><span><b>{t.code}</b> {t.station} · {t.kind}{t.linkedCode ? ` (linked to ${t.linkedCode})` : ''} · {t.status}<br /><span className="hint">{t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}</span></span></li>)}</ul>
        )}
      </section>
      {prints.length > 0 && (
        <section><h3 className="sec-title">Print requests</h3>
          <ul className="timeline">{prints.map((p) => <li key={p.id}><time>{formatTime(p.requestedAt)}</time><span>{p.width} mm · {p.duplicate ? `duplicate copy ${p.copy}` : 'first copy'} · requested by {p.requestedBy}</span></li>)}</ul>
          <p className="hint">"Requested" means the print dialog was opened. A browser can't confirm paper came out.</p>
        </section>
      )}
      <section>
        <h3 className="sec-title">Audit trail</h3>
        <ul className="timeline">{trail.map((a) => <li key={a.id}><time>{formatTime(a.at)}</time><span><b>{a.action}</b> · {a.actor}{a.reason ? ` · “${a.reason}”` : ''}{a.detail ? <><br /><span className="hint">{a.detail}</span></> : null}</span></li>)}</ul>
      </section>
      {refunding && sale && (
        <ApprovalDialog title={`Refund ${sale.receiptNo}`} danger description={`Full cash refund of ${formatINR(sale.totals.total)} from the drawer of the shift that is open now. The original sale stays as it is.`}
          confirmLabel={`Refund ${formatINR(sale.totals.total)}`} onClose={() => setRefunding(false)}
          onConfirm={async (reason, approvedBy) => { await R.refundSale(ctx, { saleId: sale.id, reason, approvedBy, opId: newId('op') }); toast('Refund recorded.'); }} />
      )}
      {voiding && (
        <ApprovalDialog title="Void this order" danger description="The order stays on record as voided. If the kitchen has it, they get a VOID ticket." confirmLabel="Void order" onClose={() => setVoiding(false)}
          onConfirm={async (reason, approvedBy) => { await R.voidOrder(ctx, { orderId: order.id, reason, approvedBy, opId: newId('op') }); toast('Order voided.'); }} />
      )}
    </div>
  );
}
