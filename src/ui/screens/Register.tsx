import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDb } from '../../db/db';
import * as R from '../../db/repo';
import { formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { kitchenDelta, unsentCount } from '../../domain/kitchen';
import { formatINR, formatPrice, parseRupees } from '../../domain/money';
import { itemCount, liveLines } from '../../domain/order';
import { searchMenu, type SearchHit } from '../../domain/search';
import { DEMO_TAX, orderTotals } from '../../domain/tax';
import type { MenuItem, Order, OrderLine } from '../../domain/types';
import { ApprovalDialog, Dialog, SearchIcon } from '../components/ui';
import { errorText, toast, useActor } from '../store';
import { FoodArt } from './art';
import { ItemSheet } from './ItemSheet';
import { PaymentDialog } from './Payment';

export function RegisterScreen() {
  const shift = useLiveQuery(() => R.getOpenShift().then((s) => s ?? null), []);
  if (shift === undefined) return <div className="page" aria-busy="true" />;
  if (!shift) return <OpenShift />;
  return <Register />;
}

function OpenShift() {
  const actor = useActor();
  const [floatText, setFloatText] = useState('2000');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const op = useRef(newId('op'));
  const last = useLiveQuery(() => getDb().shifts.where('status').equals('closed').reverse().sortBy('closedAt').then((x) => x[0] ?? null), []);
  const open = async () => {
    const p = parseRupees(floatText);
    if (p === null) { setErr('Enter the cash in the drawer, e.g. 2000.'); return; }
    setBusy(true);
    try { await R.openShift({ actor }, { openingFloat: p, opId: op.current }); toast('Shift open. Ring in the first order.'); } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <form className="card stack" style={{ width: 'min(440px, 100%)', padding: 24 }} onSubmit={(e) => { e.preventDefault(); void open(); }}>
        <div>
          <h1 style={{ fontSize: 24 }}>Open a shift</h1>
          <p className="hint">Count the cash in the drawer before the first sale. You are signed in as {actor.name}; switch role at the top right.</p>
        </div>
        <label className="field"><span>Opening float (cash in drawer)</span>
          <input className="input num" style={{ fontSize: 20 }} inputMode="decimal" value={floatText} onChange={(e) => setFloatText(e.target.value)} autoFocus data-testid="float-input" />
        </label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary big wide" disabled={busy} data-testid="open-shift">Open shift</button>
        {last?.close && <p className="hint">Last shift closed {formatTime(last.close.closedAt)} by {last.close.closedBy}: net sales {formatINR(last.close.netSales)}, variance {formatINR(last.close.variance)}.</p>}
      </form>
    </div>
  );
}

function Register() {
  const actor = useActor();
  const ctx = useMemo(() => ({ actor }), [actor]);
  const menu = useLiveQuery(() => getDb().menu.orderBy('sort').toArray(), []) ?? [];
  const settings = useLiveQuery(() => R.getSettings(), []);
  const activeId = useLiveQuery(() => R.getActiveOrderId(), []);
  const order = useLiveQuery(() => (activeId ? getDb().orders.get(activeId) : undefined), [activeId]);
  const [cat, setCat] = useState<string>('Favourites');
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const [sheet, setSheet] = useState<{ item: MenuItem; line?: OrderLine } | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const sending = useRef(false);

  // Make sure there's always a cart (restored after reload from the saved active order).
  useEffect(() => {
    if (activeId === undefined) return;
    if (!activeId || (order && (order.held || order.status === 'completed' || order.status === 'voided'))) {
      R.ensureActiveOrder(ctx).catch((e) => toast(errorText(e), 'bad'));
    }
  }, [activeId, order, ctx]);

  const cats = useMemo(() => ['Favourites', ...[...new Set(menu.map((m) => m.category))], 'All'], [menu]);
  const hits: SearchHit[] = useMemo(() => (q.trim() ? searchMenu(menu, q) : []), [menu, q]);
  const shown: { item: MenuItem; hit?: SearchHit }[] = q.trim()
    ? hits.map((h) => ({ item: h.item, hit: h }))
    : menu.filter((m) => (cat === 'All' ? true : cat === 'Favourites' ? m.favorite : m.category === cat)).map((item) => ({ item }));
  useEffect(() => setCursor(0), [q, cat]);

  const add = useCallback(async (item: MenuItem, viaSheet = false) => {
    if (!item.available) { toast(`${item.name} is sold out. Offer something else or mark it available in Menu.`, 'warn'); return; }
    if (!viaSheet && item.variants.length > 1) { setSheet({ item }); return; }
    const typed = searchRef.current?.value ?? '';
    try {
      // The first tap right after opening a shift can land before the cart exists: create it, don't drop the tap.
      const target = order ?? (await R.ensureActiveOrder(ctx));
      if (!target) return;
      await R.addItem(ctx, target.id, item.id, {});
      // Clear the search only if the cashier hasn't already started typing the next item.
      setQ((cur) => (cur === typed ? '' : cur));
      searchRef.current?.focus();
    } catch (e) { toast(errorText(e), 'bad'); }
  }, [order, ctx]);

  const send = useCallback(async () => {
    if (!order || sending.current) return;
    if (kitchenDelta(order.lines).length === 0) { toast('Nothing new for the kitchen.'); return; }
    sending.current = true;
    try {
      const t = await R.sendToKitchen(ctx, order.id, newId('op'));
      toast(`Sent to kitchen: ${t.map((x) => `${x.code} (${x.station}${x.kind !== 'new' ? `, ${x.kind}` : ''})`).join(', ')}`);
    } catch (e) { toast(errorText(e), 'bad'); } finally { sending.current = false; }
  }, [order, ctx]);

  const canPay = !!order && liveLines(order).length > 0;
  const review = useCallback(() => { if (canPay && order) setPayingId(order.id); }, [canPay, order]);

  // Keyboard: "/" search, ↑↓ + Enter pick, Ctrl+Enter send to kitchen, F8 review payment. Never active under a dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const inField = (e.target as HTMLElement)?.matches?.('input, textarea, select');
      if (e.key === '/' && !inField) { e.preventDefault(); searchRef.current?.focus(); return; }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); return; }
      if (e.key === 'F8') { e.preventDefault(); review(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send, review]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, Math.max(0, shown.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Escape') { setQ(''); }
    else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (!q.trim()) return; // Enter on an empty search never adds anything
      const pick = shown[cursor]?.item;
      if (!pick) return;
      if (e.shiftKey && pick.available) setSheet({ item: pick }); else void add(pick);
    }
  };

  return (
    <div className={`register density-${settings?.density ?? 'compact'}`}>
      <nav className="cats" aria-label="Menu categories">
        {cats.map((c) => <button key={c} aria-pressed={!q && cat === c} onClick={() => { setCat(c); setQ(''); }}>{c === 'Favourites' ? '★ Favourites' : c}<small>{c === 'All' ? menu.length : c === 'Favourites' ? menu.filter((m) => m.favorite).length : menu.filter((m) => m.category === c).length}</small></button>)}
      </nav>
      <section className="menu" aria-label="Menu">
        <div className="menu-top">
          <div className="search">
            <SearchIcon />
            <label className="sr" htmlFor="menu-search">Search menu</label>
            <input id="menu-search" ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchKey} placeholder="Search: name, alias (cc) or initials (ps)"
              autoComplete="off" role="combobox" aria-expanded={!!q} aria-controls="menu-grid" aria-activedescendant={q && shown[cursor] ? `tile-${shown[cursor]!.item.id}` : undefined} data-testid="search" />
            <span className="kbdhint" aria-hidden="true"><kbd>/</kbd> search <kbd>↵</kbd> add</span>
          </div>
        </div>
        <div className="cat-chips" role="group" aria-label="Menu categories">
          {cats.map((c) => <button key={c} aria-pressed={!q && cat === c} onClick={() => { setCat(c); setQ(''); }}>{c === 'Favourites' ? '★ Favourites' : c}</button>)}
        </div>
        {q && shown.length === 0 ? (
          <div className="empty" role="status"><b>No item matches “{q}”.</b><span>Check the spelling, try initials (ps = Paneer Sandwich), or add it in Menu.</span></div>
        ) : (
          <div className="grid" id="menu-grid" role="listbox" aria-label={q ? `Results for ${q}` : cat}>
            {shown.map(({ item, hit }, i) => (
              <button key={item.id} id={`tile-${item.id}`} role="option" aria-selected={!!q && i === cursor} className={`tile ${!item.available ? 'out' : ''} ${q && i === cursor ? 'active' : ''}`}
                onClick={() => void add(item)} onContextMenu={(e) => { e.preventDefault(); if (item.available) setSheet({ item }); }}
                aria-label={`${item.name}, ${formatPrice(item.price)}${item.available ? '' : ', sold out'}`} data-testid={`tile-${item.name}`}>
                {settings?.images && <span className="art" aria-hidden="true"><FoodArt category={item.category} name={item.name} /></span>}
                {item.favorite && <span className="fav" aria-hidden="true">★</span>}
                <span className="nm">{item.name}</span>
                {hit && (hit.reason === 'alias' || hit.reason === 'initials') && <span className="why">{hit.reason === 'alias' ? `alias “${hit.alias}”` : 'initials'}</span>}
                <span className="meta">{item.variants.length > 1 ? `${item.variants.length} sizes` : item.modifiers.length ? `${item.modifiers.length} options` : item.category}</span>
                <span className="pr"><span className="num">{item.variants.length > 1 ? `from ${formatPrice(item.price)}` : formatPrice(item.price)}</span>{!item.available && <span className="pill bad">Sold out</span>}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      {order && <Basket order={order} open={basketOpen} onEdit={(line) => { const it = menu.find((m) => m.id === line.itemId); if (it) setSheet({ item: it, line }); }} onSend={send} onReview={review} />}
      {order && (
        <div className="mobilebar">
          <button className="btn" onClick={() => setBasketOpen((x) => !x)} aria-expanded={basketOpen}>Basket ({itemCount(order)})</button>
          <span className="num" style={{ fontWeight: 700, marginLeft: 'auto' }}>{formatINR(orderTotals(liveLines(order), DEMO_TAX, order.discount).total)}</span>
          <button className="btn primary" onClick={review} disabled={!canPay}>Pay</button>
        </div>
      )}
      {sheet && order && (
        <ItemSheet item={sheet.item} line={sheet.line} onClose={() => { setSheet(null); searchRef.current?.focus(); }}
          onAdd={async (c) => {
            const typed = searchRef.current?.value ?? '';
            try {
              if (sheet.line) await R.editLine(ctx, order.id, sheet.line.id, sheet.item.id, c);
              else await R.addItem(ctx, order.id, sheet.item.id, c);
              setQ((cur) => (cur === typed ? '' : cur));
            } catch (e) { toast(errorText(e), 'bad'); throw e; }
          }} />
      )}
      {payingId && <PaymentHost orderId={payingId} onClose={() => setPayingId(null)} onNewOrder={() => { setPayingId(null); searchRef.current?.focus(); }} />}
      <Guide order={order} />
    </div>
  );
}

/** Keeps the payment dialog on the order being paid, even after the register moves on to a new cart. */
function PaymentHost({ orderId, onClose, onNewOrder }: { orderId: string; onClose: () => void; onNewOrder: () => void }) {
  const order = useLiveQuery(() => getDb().orders.get(orderId), [orderId]);
  if (!order) return null;
  return <PaymentDialog order={order} onClose={onClose} onNewOrder={onNewOrder} />;
}

function Basket({ order, open, onEdit, onSend, onReview }: { order: Order; open: boolean; onEdit: (l: OrderLine) => void; onSend: () => void; onReview: () => void }) {
  const actor = useActor();
  const ctx = { actor };
  const totals = orderTotals(liveLines(order), DEMO_TAX, order.discount);
  const unsent = unsentCount(order.lines);
  const held = useLiveQuery(() => getDb().orders.filter((o) => o.held && o.status !== 'completed' && o.status !== 'voided').toArray(), []) ?? [];
  const lastSale = useLiveQuery(() => getDb().sales.orderBy('createdAt').last(), []);
  const pending = order.status === 'awaiting_payment';
  const [dlg, setDlg] = useState<null | 'discount' | 'void' | 'held'>(null);
  const [disc, setDisc] = useState<{ kind: 'percent' | 'fixed'; text: string }>({ kind: 'percent', text: '10' });
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast(errorText(e), 'bad'));
  const locked = pending;
  const discValue = disc.kind === 'percent' ? Math.round(Number(disc.text) * 100) : parseRupees(disc.text) ?? NaN;

  return (
    <aside className={`basket ${open ? 'open' : ''}`} aria-label="Current order">
      <div className="basket-h">
        <div className="row">
          <div className="seg" role="group" aria-label="Order type">
            <button aria-pressed={order.type === 'takeaway'} disabled={locked} onClick={() => run(() => R.setOrderType(ctx, order.id, 'takeaway'))}>Takeaway</button>
            <button aria-pressed={order.type === 'dine-in'} disabled={locked} onClick={() => run(() => R.setOrderType(ctx, order.id, 'dine-in', order.tableLabel || 'T1'))}>Dine-in</button>
          </div>
          {order.type === 'dine-in' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="sr">Table</span>
              <input className="input" style={{ width: 70, minHeight: 40 }} value={order.tableLabel} disabled={locked} aria-label="Table label" onChange={(e) => run(() => R.setOrderType(ctx, order.id, 'dine-in', e.target.value))} />
            </label>
          )}
          <span className="token">{order.token ? `Token ${order.token}` : 'New order'}</span>
        </div>
        <div className="row" style={{ fontSize: 13 }}>
          {held.length > 0 && <button className="btn ghost" style={{ minHeight: 36, padding: '0 8px' }} onClick={() => setDlg('held')}>Held orders ({held.length})</button>}
          {lastSale && <a href={`#/orders/${lastSale.orderId}`} className="hint" style={{ marginLeft: 'auto' }}>Last sale {lastSale.receiptNo} · {formatTime(lastSale.createdAt)}</a>}
        </div>
        {pending && <div className="banner warn" role="status">UPI payment pending. <button className="btn" onClick={onReview}>Open payment</button></div>}
      </div>
      <div className="lines" aria-live="polite">
        {order.lines.length === 0 ? (
          <div className="empty"><b>No items yet</b><span>Tap an item, or press <kbd>/</kbd> and type “cc” for Cold Coffee.</span></div>
        ) : order.lines.map((l) => {
          const mods = l.modifiers.map((m) => (m.price ? `${m.name} +${formatPrice(m.price)}` : m.name));
          const pendingQty = l.qty - l.sentQty;
          return (
            <div key={l.id} className={`line ${l.qty === 0 ? 'cancelled' : ''}`} data-testid={`line-${l.name}`}>
              <div>
                <div className="nm">{l.name}{l.variantName ? ` · ${l.variantName}` : ''}</div>
                {mods.length > 0 && <div className="sub">{mods.join(' · ')}</div>}
                {l.note && <div className="note">“{l.note}”</div>}
              </div>
              <div className="amt num">{formatINR((l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0)) * l.qty)}</div>
              <div className="qty">
                <button className="iconbtn" aria-label={`One less ${l.name}`} disabled={locked || l.qty === 0} onClick={() => run(() => R.changeQty(ctx, order.id, l.id, l.qty - 1))}>−</button>
                <span className="n num" aria-label={`Quantity ${l.qty}`}>{l.qty}</span>
                <button className="iconbtn" aria-label={`One more ${l.name}`} disabled={locked} onClick={() => run(() => R.changeQty(ctx, order.id, l.id, l.qty + 1))}>+</button>
                {l.sentQty === 0 && !locked && <button className="btn ghost" style={{ minHeight: 40, padding: '0 10px' }} onClick={() => onEdit(l)}>Options / note</button>}
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                  {l.sentQty > 0 && <span className="tag sent">Sent {l.sentQty}</span>}
                  {pendingQty > 0 && l.sentQty > 0 && <span className="tag pend">+{pendingQty} not sent</span>}
                  {pendingQty < 0 && <span className="tag pend">Cancel {-pendingQty} not sent</span>}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="basket-f">
        <dl className="sums">
          <dt>Subtotal</dt><dd className="num" style={{ margin: 0, textAlign: 'right' }}>{formatINR(totals.subtotal)}</dd>
          {order.discount && <><dt className="disc">Discount · {order.discount.kind === 'percent' ? `${order.discount.value / 100}%` : formatINR(order.discount.value)} <button className="btn ghost" style={{ minHeight: 28, padding: '0 6px', fontSize: 12 }} disabled={locked} onClick={() => run(() => R.removeDiscount(ctx, order.id))}>remove</button></dt><dd className="num disc" style={{ margin: 0, textAlign: 'right' }}>−{formatINR(totals.discount)}</dd></>}
          <dt>Synthetic tax 5%</dt><dd className="num" style={{ margin: 0, textAlign: 'right' }}>{formatINR(totals.tax)}</dd>
          <dt className="total">Total</dt><dd className="total num" style={{ margin: 0, textAlign: 'right' }} data-testid="basket-total">{formatINR(totals.total)}</dd>
        </dl>
        <div className="acts">
          <button className="btn" disabled={locked || liveLines(order).length === 0} onClick={() => run(() => R.holdOrder(ctx, order.id).then(() => toast('Order held. Recover it from "Held orders".')))}>Hold</button>
          <button className="btn dark" disabled={locked || unsent === 0} onClick={onSend} data-testid="send-kitchen">Send to kitchen{unsent ? ` (${unsent})` : ''} <kbd>Ctrl ↵</kbd></button>
          <div style={{ display: 'flex', gap: 8, gridColumn: '1 / -1' }}>
            <button className="btn" style={{ flex: 1 }} disabled={locked || liveLines(order).length === 0} onClick={() => setDlg('discount')}>Discount</button>
            <button className="btn danger" style={{ flex: 1 }} disabled={locked || order.lines.length === 0} onClick={() => setDlg('void')}>Void order</button>
          </div>
          <button className="btn primary big pay" disabled={liveLines(order).length === 0} onClick={onReview} data-testid="review-payment">
            {pending ? 'Resume payment' : 'Review payment'} · <span className="num">{formatINR(totals.total)}</span> <kbd>F8</kbd>
          </button>
        </div>
      </div>
      {dlg === 'discount' && (
        <ApprovalDialog title="Apply a discount" description="Discounts need a manager's approval and a reason." confirmLabel="Apply discount"
          canConfirm={Number.isFinite(discValue) && discValue > 0} onClose={() => setDlg(null)}
          extra={<div style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
            <div className="seg" role="group" aria-label="Discount type">
              <button type="button" aria-pressed={disc.kind === 'percent'} onClick={() => setDisc({ kind: 'percent', text: '10' })}>%</button>
              <button type="button" aria-pressed={disc.kind === 'fixed'} onClick={() => setDisc({ kind: 'fixed', text: '50' })}>₹</button>
            </div>
            <label className="field" style={{ flex: 1 }}><span>{disc.kind === 'percent' ? 'Percent off' : 'Rupees off'}</span>
              <input className="input num" inputMode="decimal" value={disc.text} onChange={(e) => setDisc({ ...disc, text: e.target.value })} />
            </label>
          </div>}
          onConfirm={(reason, approvedBy) => R.applyDiscount(ctx, order.id, { kind: disc.kind, value: discValue, reason, approvedBy })} />
      )}
      {dlg === 'void' && (
        <ApprovalDialog title="Void this order" danger description={order.lines.some((l) => l.sentQty > 0) ? 'The kitchen will get a VOID ticket so they stop making it. The order stays on record.' : 'Nothing was sent to the kitchen. The order stays on record as voided.'}
          confirmLabel="Void order" onClose={() => setDlg(null)}
          onConfirm={async (reason, approvedBy) => { await R.voidOrder(ctx, { orderId: order.id, reason, approvedBy, opId: newId('op') }); toast('Order voided.'); }} />
      )}
      {dlg === 'held' && (
        <Dialog title="Held orders" onClose={() => setDlg(null)}>
          {held.map((h) => (
            <div className="issue" key={h.id} style={{ gridTemplateColumns: '1fr auto' }}>
              <span><b>{h.token ? `Token ${h.token}` : 'No token'}</b> · {itemCount(h)} items · {formatINR(orderTotals(liveLines(h), DEMO_TAX, h.discount).total)}<br /><span className="hint">{liveLines(h).map((l) => `${l.qty}× ${l.name}`).join(', ')} · held {formatTime(h.updatedAt)}</span></span>
              <button className="btn primary" onClick={() => run(async () => { await R.resumeOrder(ctx, h.id); setDlg(null); })}>Resume</button>
            </div>
          ))}
          {held.length === 0 && <p className="hint">No held orders.</p>}
        </Dialog>
      )}
    </aside>
  );
}

/** Dismissible walkthrough for the canonical sample order. Steps tick themselves off from real data. */
function Guide({ order }: { order: Order | undefined }) {
  const settings = useLiveQuery(() => R.getSettings(), []);
  const sales = useLiveQuery(() => getDb().sales.count(), []) ?? 0;
  const tickets = useLiveQuery(() => getDb().tickets.count(), []) ?? 0;
  if (!settings || settings.guideDismissed) return null;
  const has = (n: string, pred: (l: OrderLine) => boolean = () => true) => !!order?.lines.some((l) => l.name === n && l.qty > 0 && pred(l));
  const steps: [boolean, string][] = [
    [true, 'Shift is open'],
    [has('Chai', (l) => l.qty >= 2) || sales > 0, 'Add 2 × Chai (tap twice, or type “chai” ↵ ↵)'],
    [has('Cold Coffee', (l) => l.modifiers.some((m) => m.name === 'Less ice')) || sales > 0, 'Cold Coffee, Regular, with Less ice (type “cc”)'],
    [has('Paneer Sandwich', (l) => /cut in half/i.test(l.note)) || sales > 0, 'Paneer Sandwich with the note “Cut in half” (type “ps”, then Options / note)'],
    [tickets > 0, 'Send to kitchen (Ctrl ↵)'],
    [sales > 0, 'Review payment (F8): total ₹430.50, cash ₹500 → change ₹69.50'],
  ];
  return (
    <aside className="guide" aria-label="Guided sample order">
      <button className="iconbtn x" style={{ color: '#fff', width: 36, height: 36, background: 'transparent', border: 0 }} aria-label="Dismiss guide" onClick={() => void R.saveSettings({ guideDismissed: true })}>×</button>
      <h2>Try the sample takeaway order</h2>
      <ol>{steps.map(([done, label]) => <li key={label} className={done ? 'done' : ''}><span aria-hidden="true">{done ? '✓' : '○'}</span><span>{label}{done ? <span className="sr"> (done)</span> : ''}</span></li>)}</ol>
      <p className="hint" style={{ color: '#cbbcc6' }}>Then open Kitchen in a second tab, and close the shift when you're done.</p>
    </aside>
  );
}
