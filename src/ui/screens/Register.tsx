import { useLiveQuery } from '../../client/live';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getDb } from '../../db/db';
import * as R from '../../client/api';
import { formatTime } from '../../domain/businessDate';
import { newId } from '../../domain/ids';
import { kitchenDelta, unsentCount } from '../../domain/kitchen';
import { formatINR, formatPrice, parseRupees } from '../../domain/money';
import { itemCount, liveLines } from '../../domain/order';
import { searchMenu, type SearchHit } from '../../domain/search';
import { DEMO_TAX, orderTotals } from '../../domain/tax';
import type { KitchenTicket, MenuItem, Order, OrderLine } from '../../domain/types';
import { FoodArt, ReceiptArt } from '../components/art';
import { Icon } from '../components/icons';
import { ApprovalDialog, Dialog, useMedia } from '../components/ui';
import { announce, errorText, statusStore, toast, useActor, useStatus } from '../store';
import { ItemDrawer } from './ItemSheet';
import { PaymentDialog } from './Payment';

const NARROW = '(max-width: 859px)';
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A short highlight that shows what just changed. Uses the Web Animations API so it can repeat on every add. */
function pulse(el: Element | null) {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return;
  (el as HTMLElement).animate([{ backgroundColor: '#ECF0FF', borderColor: '#254AE4', offset: 0 }], { duration: reduceMotion() ? 250 : 600, easing: 'ease-out' });
}
const lineGross = (l: OrderLine) => (l.unitPrice + l.modifiers.reduce((a, m) => a + m.price, 0)) * l.qty;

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
    if (p === null) { setErr('Enter the cash in the drawer, for example 2000.'); return; }
    setBusy(true);
    try { await R.openShift({ actor }, { openingFloat: p, opId: op.current }); toast('Shift open. Ring in the first order.'); } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <form className="card stack" style={{ width: 'min(440px, 100%)', padding: 24, gap: 18 }} onSubmit={(e) => { e.preventDefault(); void open(); }}>
        <div className="stack" style={{ gap: 6 }}>
          <h1>Open a shift</h1>
          <p className="hint">Count the cash in the drawer before the first sale. You are signed in as {actor.name}. Switch role at the top right.</p>
        </div>
        <label className="field"><span>Opening float (cash in drawer)</span>
          <input className="input num" style={{ fontSize: 22, fontWeight: 600, minHeight: 52 }} inputMode="decimal" value={floatText} onChange={(e) => setFloatText(e.target.value)} autoFocus data-testid="float-input" />
        </label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary big wide" disabled={busy} data-testid="open-shift">{busy ? 'Opening…' : 'Open shift'}</button>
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
  const narrow = useMedia(NARROW);
  const status = useStatus();
  const [cat, setCat] = useState<string>('Favourites');
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const [drawer, setDrawer] = useState<{ item: MenuItem; line?: OrderLine } | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

  // There is always a cart (restored after a reload from the saved active order).
  useEffect(() => {
    if (activeId === undefined) return;
    if (!activeId || (order && (order.held || order.status === 'completed' || order.status === 'voided'))) {
      R.ensureActiveOrder(ctx).catch((e) => toast(errorText(e), 'bad'));
    }
  }, [activeId, order, ctx]);

  const cats = useMemo(() => ['Favourites', ...new Set(menu.map((m) => m.category)), 'All'], [menu]);
  const searching = q.trim().length > 0;
  const hits: SearchHit[] = useMemo(() => (searching ? searchMenu(menu, q) : []), [menu, q, searching]);
  const shown: { item: MenuItem; hit?: SearchHit }[] = searching
    ? hits.map((h) => ({ item: h.item, hit: h }))
    : menu.filter((m) => (cat === 'All' ? true : cat === 'Favourites' ? m.favorite : m.category === cat)).map((item) => ({ item }));
  useEffect(() => setCursor(0), [q, cat]);
  useEffect(() => { if (searching) document.getElementById(`tile-${shown[cursor]?.item.id}`)?.scrollIntoView({ block: 'nearest' }); }, [cursor, searching, shown]);
  const locked = order?.status === 'awaiting_payment';

  const add = useCallback(async (item: MenuItem) => {
    if (!item.available) { toast(`${item.name} is sold out. Offer something else, or mark it available in Menu.`, 'warn'); announce(`${item.name} is sold out.`); return; }
    if (item.variants.length > 1) { setDrawer({ item }); return; }
    if (locked) { toast('A UPI payment is pending for this order. Finish or cancel it first.', 'warn'); return; }
    const typed = searchRef.current?.value ?? '';
    try {
      // The first tap right after opening a shift can land before the cart exists: create it, don't drop the tap.
      const target = order ?? (await R.ensureActiveOrder(ctx));
      if (!target) return;
      await R.addItem(ctx, target.id, item.id, {});
      pulse(document.getElementById(`tile-${item.id}`));
      announce(`Added ${item.name}.`);
      // Clear the search only if the cashier hasn't already started typing the next item, and keep typing there.
      if (typed) { setQ((cur) => (cur === typed ? '' : cur)); searchRef.current?.focus(); }
    } catch (e) { toast(errorText(e), 'bad'); }
  }, [order, ctx, locked]);

  const send = useCallback(async () => {
    if (!order || sending.current) return;
    if (locked) return;
    if (kitchenDelta(order.lines).length === 0) { toast('Nothing new for the kitchen.'); return; }
    sending.current = true;
    try {
      const t = await R.sendToKitchen(ctx, order.id, newId('op'));
      toast(`Sent to kitchen: ${t.map((x) => `${x.code} (${x.station}${x.kind !== 'new' ? `, ${x.kind}` : ''})`).join(', ')}`);
      announce('Sent to the kitchen.');
    } catch (e) { toast(errorText(e), 'bad'); } finally { sending.current = false; }
  }, [order, ctx, locked]);

  const canPay = !!order && liveLines(order).length > 0;
  const review = useCallback(() => { if (canPay && order) { setSheetOpen(false); setPayingId(order.id); } }, [canPay, order]);
  const pickCat = (c: string) => { setCat(c); setQ(''); gridRef.current?.scrollTo({ top: 0 }); };

  // Keyboard: "/" or just start typing to search, ↑↓ + Enter to pick, Ctrl+Enter sends to the kitchen, F8 reviews payment.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const t = e.target as HTMLElement | null;
      const inField = !!t?.matches?.('input, textarea, select, [contenteditable="true"]');
      if (e.key === '/' && !inField) { e.preventDefault(); searchRef.current?.focus(); return; }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); return; }
      if (e.key === 'F8') { e.preventDefault(); review(); return; }
      if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key)) {
        e.preventDefault(); searchRef.current?.focus(); setQ((cur) => cur + e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [send, review]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, Math.max(0, shown.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Escape') { if (q) { e.preventDefault(); setQ(''); } }
    else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (!searching) return; // Enter on an empty search never adds anything
      const pick = shown[cursor]?.item;
      if (!pick) return;
      if (e.shiftKey && pick.available) setDrawer({ item: pick }); else void add(pick);
    }
  };

  const totals = order ? orderTotals(liveLines(order), DEMO_TAX, order.discount) : null;
  const editLine = (line: OrderLine) => { const it = menu.find((m) => m.id === line.itemId); if (it) setDrawer({ item: it, line }); };
  const bill = (inSheet: boolean) => order && (
    <Bill order={order} menu={menu} inSheet={inSheet} onClose={() => setSheetOpen(false)} onEdit={editLine} onSend={send} onReview={review} />
  );
  const density = settings?.density === 'compact' ? 'compact' : 'standard';

  return (
    <div className={`register density-${density}`}>
      <section className="catalogue" aria-label="Menu">
        <div className="cat-top">
          {order && (
            <div className="seg" role="group" aria-label="Order type">
              <button type="button" aria-pressed={order.type === 'takeaway'} disabled={locked} onClick={() => R.setOrderType(ctx, order.id, 'takeaway').catch((er) => toast(errorText(er), 'bad'))}>Takeaway</button>
              <button type="button" aria-pressed={order.type === 'dine-in'} disabled={locked} onClick={() => R.setOrderType(ctx, order.id, 'dine-in', order.tableLabel || 'T1').catch((er) => toast(errorText(er), 'bad'))}>Dine-in</button>
            </div>
          )}
          {order?.type === 'dine-in' && (
            <label className="table-field"><span>Table</span>
              <input className="input" value={order.tableLabel} disabled={locked} maxLength={6} onChange={(e) => R.setOrderType(ctx, order.id, 'dine-in', e.target.value).catch((er) => toast(errorText(er), 'bad'))} data-testid="table-input" />
            </label>
          )}
          <div className="search">
            <Icon name="search" />
            <label className="sr" htmlFor="menu-search">Search items</label>
            <input id="menu-search" ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchKey} placeholder="Search items" autoComplete="off" spellCheck={false}
              role="combobox" aria-expanded={searching} aria-controls="menu-grid" aria-autocomplete="list" aria-describedby="search-help"
              aria-activedescendant={searching && shown[cursor] ? `tile-${shown[cursor]!.item.id}` : undefined} data-testid="search" />
            <span id="search-help" className="sr">Type a name, an alias like cc, or initials like ps. Arrow keys move through results, Enter adds, Shift Enter opens options.</span>
            <span className="keys">
              {q ? <button type="button" className="clear" aria-label="Clear search" onClick={() => { setQ(''); searchRef.current?.focus(); }}><Icon name="close" size={18} /></button>
                : <><kbd>/</kbd><span className="lbl">to search</span></>}
            </span>
          </div>
          <button type="button" className="iconbtn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setShowKeys(true)}><Icon name="keyboard" /></button>
        </div>
        {!status.online && (
          <p className="banner info offline-note" role="status" data-testid="offline-note">
            <Icon name="offline" size={18} /><span>No connection to the server. Orders are saved on the server, so new items and payments can't be saved until the connection is back. Nothing already saved is lost.</span>
          </p>
        )}
        <CategoryStrip cats={cats} active={searching ? null : cat} current={cat} onPick={pickCat} />
        {searching && <p className="results-note" aria-live="polite">{shown.length === 0 ? '' : `${shown.length} ${shown.length === 1 ? 'match' : 'matches'} for “${q.trim()}”. ↑ ↓ to choose, Enter to add.`}</p>}
        {searching && shown.length === 0 ? (
          <div className="no-results" role="status">
            <Icon name="search" size={28} />
            <b>No item matches “{q}”.</b>
            <span>Check the spelling, try initials (ps for Paneer Sandwich) or an alias (cc for Cold Coffee).</span>
            <button type="button" className="btn" onClick={() => { setQ(''); searchRef.current?.focus(); }}>Clear search</button>
          </div>
        ) : (
          <div className="grid" id="menu-grid" ref={gridRef} role={searching ? 'listbox' : 'group'} aria-label={searching ? `Results for ${q}` : `${cat} items`}
            onKeyDown={(e) => {
              // Arrow keys move between tiles like a grid; Enter adds the focused tile.
              const tile = (e.target as HTMLElement).closest('.tile');
              if (!tile || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
              const tiles = [...(gridRef.current?.querySelectorAll<HTMLElement>('.tile') ?? [])];
              const i = tiles.indexOf(tile as HTMLElement);
              const top = tiles[0]?.getBoundingClientRect().top ?? 0;
              const cols = Math.max(1, tiles.filter((t) => Math.abs(t.getBoundingClientRect().top - top) < 2).length);
              const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowDown' ? i + cols : i - cols;
              if (tiles[j]) { e.preventDefault(); tiles[j]!.focus(); tiles[j]!.scrollIntoView({ block: 'nearest' }); }
            }}>
            {shown.map(({ item, hit }, i) => (
              <Tile key={item.id} item={item} hit={hit} searching={searching} active={searching && i === cursor}
                onAdd={() => void add(item)} onOptions={() => { if (item.available) setDrawer({ item }); }} />
            ))}
          </div>
        )}
        <Guide order={order} />
      </section>

      {!narrow && bill(false)}
      {narrow && order && totals && (
        <button type="button" className="vieworder" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" data-testid="view-order">
          <span>View order · <span className="num">{formatINR(totals.total)}</span></span>
          <span className="cnt">{itemCount(order)} {itemCount(order) === 1 ? 'item' : 'items'}</span>
        </button>
      )}
      {narrow && sheetOpen && order && (
        <Dialog title="Current order" variant="sheet" className="bill-sheet" plain onClose={() => setSheetOpen(false)}>{bill(true)}</Dialog>
      )}

      {drawer && order && (
        <ItemDrawer item={drawer.item} line={drawer.line} narrow={narrow} onClose={() => setDrawer(null)}
          onAdd={async (c) => {
            const typed = searchRef.current?.value ?? '';
            try {
              if (drawer.line) await R.editLine(ctx, order.id, drawer.line.id, drawer.item.id, c);
              else { await R.addItem(ctx, order.id, drawer.item.id, c); announce(`Added ${drawer.item.name}.`); }
              if (typed) setQ((cur) => (cur === typed ? '' : cur));
            } catch (e) { toast(errorText(e), 'bad'); throw e; }
          }} />
      )}
      {payingId && <PaymentHost orderId={payingId} onClose={() => setPayingId(null)} onNewOrder={() => { setPayingId(null); }} />}
      {showKeys && <ShortcutsDialog onClose={() => setShowKeys(false)} />}
    </div>
  );
}

function Tile({ item, hit, searching, active, onAdd, onOptions }: { item: MenuItem; hit?: SearchHit | undefined; searching: boolean; active: boolean; onAdd: () => void; onOptions: () => void }) {
  const sized = item.variants.length > 1;
  const from = sized ? Math.min(...item.variants.map((v) => v.price)) : item.price;
  const price = sized ? `from ${formatPrice(from)}` : formatPrice(item.price);
  const meta = sized ? `${item.variants.length} sizes` : item.modifiers.length ? `${item.modifiers.length} ${item.modifiers.length === 1 ? 'option' : 'options'}` : '';
  return (
    <button type="button" id={`tile-${item.id}`} role={searching ? 'option' : undefined} aria-selected={searching ? active : undefined}
      className={`tile ${item.available ? '' : 'out'} ${active ? 'cursor' : ''}`} aria-disabled={item.available ? undefined : true}
      aria-label={`${item.name}, ${price}${sized ? ', choose a size' : ''}${item.available ? '' : ', sold out'}`} title={item.name}
      onClick={onAdd} onKeyDown={(e) => { if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); onOptions(); } }}
      onContextMenu={(e) => { e.preventDefault(); onOptions(); }} data-testid={`tile-${item.name}`}>
      <span className="nm">{item.name}</span>
      <FoodArt name={item.name} />
      <span className="foot">
        <span className="pr">{price}</span>
        {hit && (hit.reason === 'alias' || hit.reason === 'initials') && <span className="why">{hit.reason === 'alias' ? `“${hit.alias}”` : 'initials'}</span>}
        {meta && !hit && <span className="meta">{meta}</span>}
        {item.available ? <span className="add" aria-hidden="true"><Icon name="plus" size={16} /></span> : <span className="soldout">Sold out</span>}
      </span>
    </button>
  );
}

/** One row of categories. Whatever doesn't fit goes behind a labelled "More" button that works by touch and keyboard. */
function CategoryStrip({ cats, active, current, onPick }: { cats: string[]; active: string | null; current: string; onPick: (c: string) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<string[]>(cats);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const meas = measureRef.current;
    if (!wrap || !meas) return;
    const compute = () => {
      const cs = getComputedStyle(wrap);
      const avail = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const kids = [...meas.children] as HTMLElement[];
      const widths = kids.slice(0, cats.length).map((k) => k.offsetWidth);
      const moreW = kids[cats.length]?.offsetWidth ?? 120;
      const gap = 8;
      const all = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1);
      if (all <= avail) { setVisible(cats); return; }
      // Keep the current category on screen, then fill left to right; the rest go under "More".
      const ci = Math.max(0, cats.indexOf(current));
      let budget = avail - moreW - gap - (widths[ci] ?? 0);
      const keep = new Set<number>([ci]);
      for (let i = 0; i < cats.length; i++) {
        if (i === ci) continue;
        const w = (widths[i] ?? 0) + gap;
        if (w > budget) break;
        keep.add(i); budget -= w;
      }
      setVisible(cats.filter((_, i) => keep.has(i)));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(wrap);
    document.fonts?.ready.then(compute).catch(() => {});
    return () => ro.disconnect();
  }, [cats, current]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!popRef.current?.contains(e.target as Node) && !moreRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const hidden = cats.filter((c) => !visible.includes(c));
  const chip = (c: string, extra: React.ComponentProps<'button'> = {}) => (
    <button key={c} type="button" className="cat" aria-pressed={active === c} onClick={() => onPick(c)} {...extra}>
      {c === 'Favourites' && <Icon name="star" size={18} />}{c}
    </button>
  );
  const pickFromMore = (c: string) => {
    setOpen(false);
    onPick(c);
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`cat-${c}`)?.focus()));
  };
  const onPopKey = (e: React.KeyboardEvent) => {
    const items = [...(popRef.current?.querySelectorAll('button') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); moreRef.current?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };
  return (
    <div className="cats" ref={wrapRef} role="group" aria-label="Menu categories">
      <div className="measure" ref={measureRef} aria-hidden="true">
        {cats.map((c) => <span key={c} className="cat">{c === 'Favourites' && <Icon name="star" size={18} />}{c}</span>)}
        <span className="cat">More (8) <Icon name="chevronDown" size={18} /></span>
      </div>
      {cats.filter((c) => visible.includes(c)).map((c) => chip(c, { id: `cat-${c}` }))}
      {hidden.length > 0 && (
        <div className="cat-more">
          <button ref={moreRef} type="button" className="cat" aria-expanded={open} aria-controls="cat-more-list" data-testid="cat-more"
            aria-label={`More categories (${hidden.length})`}
            onClick={() => { setOpen((o) => !o); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || ((e.key === 'Enter' || e.key === ' ') && !open)) {
                e.preventDefault();
                flushSync(() => setOpen(true)); // render the list now so focus can move into it within this key press
                popRef.current?.querySelector('button')?.focus();
              }
            }}>
            More ({hidden.length}) <Icon name="chevronDown" size={18} />
          </button>
          {open && (
            <div className="cat-pop" id="cat-more-list" ref={popRef} role="group" aria-label="More categories" onKeyDown={onPopKey}>
              {hidden.map((c) => (
                <button key={c} type="button" aria-pressed={active === c} onClick={() => pickFromMore(c)}>
                  {c === 'Favourites' && <Icon name="star" size={18} />}{c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Keeps the payment dialog on the order being paid, even after the register moves on to a new cart. */
function PaymentHost({ orderId, onClose, onNewOrder }: { orderId: string; onClose: () => void; onNewOrder: () => void }) {
  const order = useLiveQuery(() => getDb().orders.get(orderId), [orderId]);
  if (!order) return null;
  return <PaymentDialog order={order} onClose={onClose} onNewOrder={onNewOrder} />;
}

function Bill({ order, menu, inSheet, onClose, onEdit, onSend, onReview }: {
  order: Order; menu: MenuItem[]; inSheet: boolean; onClose: () => void; onEdit: (l: OrderLine) => void; onSend: () => void; onReview: () => void;
}) {
  const actor = useActor();
  const status = useStatus();
  const [checking, setChecking] = useState(false);
  const pendingTender = useLiveQuery(() => getDb().tenders.where('orderId').equals(order.id).filter((t) => t.status === 'pending').first(), [order.id]);
  const ctx = { actor };
  const totals = orderTotals(liveLines(order), DEMO_TAX, order.discount);
  const unsent = unsentCount(order.lines);
  const held = useLiveQuery(() => getDb().orders.filter((o) => o.held && o.status !== 'completed' && o.status !== 'voided').toArray(), []) ?? [];
  const tickets = useLiveQuery(() => getDb().tickets.where('orderId').equals(order.id).sortBy('createdAt'), [order.id]) ?? [];
  const pending = order.status === 'awaiting_payment';
  const locked = pending;
  const hasLines = liveLines(order).length > 0;
  const [dlg, setDlg] = useState<null | 'discount' | 'void' | 'held'>(null);
  const [disc, setDisc] = useState<{ kind: 'percent' | 'fixed'; text: string }>({ kind: 'percent', text: '10' });
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast(errorText(e), 'bad'));
  const discValue = disc.kind === 'percent' ? Math.round(Number(disc.text) * 100) : parseRupees(disc.text) ?? NaN;
  const mountedAt = useRef(Date.now());
  const ident = `${order.type === 'dine-in' ? `Table ${order.tableLabel || '—'}` : 'Takeaway'} · ${order.token ? `Token ${order.token}` : 'New'}`;

  return (
    <aside className="bill" aria-label="Current order">
      <div className="bill-h">
        <div className="bill-title">
          <h2>Current order</h2>
          <span className="ident" data-testid="order-ident">{ident}</span>
          {inSheet && <button type="button" className="iconbtn ghost sheet-close" aria-label="Close order view" onClick={onClose}><Icon name="close" /></button>}
        </div>
        <div className="bill-tools" role="group" aria-label="Order actions">
          <button type="button" className="btn ghost" disabled={!hasLines} onClick={() => run(() => R.holdOrder(ctx, order.id).then(() => { toast(pending ? 'Order set aside with its UPI payment still pending. Find it under Held.' : 'Order held. Find it under Held.'); announce('Order held.'); }))}><Icon name="hold" size={18} />Hold</button>
          <button type="button" className="btn ghost" disabled={locked || !hasLines} onClick={() => setDlg('discount')}><Icon name="discount" size={18} />Discount</button>
          <button type="button" className="btn ghost" disabled={locked || order.lines.length === 0} onClick={() => setDlg('void')}><Icon name="void" size={18} />Void order</button>
          {held.length > 0 && <button type="button" className="btn ghost push" onClick={() => setDlg('held')} data-testid="held-orders"><Icon name="held" size={18} />Held ({held.length})</button>}
        </div>
        {pending && <div className="banner warn" role="status"><Icon name="alert" size={18} /><span>UPI payment pending{pendingTender?.providerRef ? ` · ${pendingTender.providerRef}` : ''}. Don't collect again. Hold serves the next customer.</span><button type="button" className="btn sm" onClick={onReview}>Open payment</button></div>}
        {status.storageError && (
          <div className="banner bad" role="alert" data-testid="storage-banner">
            <Icon name="alert" size={18} /><span>{status.storageError} Payment is paused until saving works.</span>
            <button type="button" className="btn sm" disabled={checking} data-testid="storage-retry" onClick={async () => {
              setChecking(true);
              try { await R.checkStorage(); statusStore.set({ storageError: null }); toast('Connected. Saving works again.'); } catch (e) { toast(errorText(e), 'bad'); } finally { setChecking(false); }
            }}>Check connection</button>
          </div>
        )}
      </div>
      <div className="bill-lines" aria-label="Order lines" tabIndex={-1}>
        {order.lines.length === 0 ? (
          <div className="bill-empty">
            <ReceiptArt size={76} />
            <b>Add an item to start the order</b>
            <span>Tap a dish, or start typing: <b>cc</b> finds Cold Coffee.</span>
          </div>
        ) : order.lines.map((l) => <BillLine key={l.id} line={l} menuItem={menu.find((m) => m.id === l.itemId)} locked={locked} fresh={Date.now() - mountedAt.current > 400} onEdit={() => onEdit(l)} orderId={order.id} />)}
      </div>
      <div className="bill-f">
        {tickets.length > 0 && <KitchenState tickets={tickets} unsent={unsent} />}
        <dl className="sums">
          <dt>Subtotal</dt><dd>{formatINR(totals.subtotal)}</dd>
          {order.discount && <>
            <dt className="disc">Discount {order.discount.kind === 'percent' ? `${order.discount.value / 100}%` : formatINR(order.discount.value)}
              <button type="button" className="linkbtn" disabled={locked} onClick={() => run(() => R.removeDiscount(ctx, order.id))}>Remove</button></dt>
            <dd>−{formatINR(totals.discount)}</dd>
          </>}
          <dt>{DEMO_TAX.label}</dt><dd>{formatINR(totals.tax)}</dd>
        </dl>
        <div className="total-row"><span>Total</span><strong data-testid="basket-total">{formatINR(totals.total)}</strong></div>
        <div className="bill-acts">
          <button type="button" className="btn send" disabled={locked || unsent === 0} onClick={onSend} data-testid="send-kitchen">
            <span className="lbl"><Icon name="bell" />{unsent === 0 && tickets.length > 0 ? 'Sent to kitchen' : 'Send to kitchen'}</span>
            <span className="lbl">{unsent > 0 && <span className="tag pend">{unsent} new</span>}<kbd>Ctrl ↵</kbd></span>
          </button>
          <button type="button" className="btn primary big paybtn" disabled={!hasLines || !!status.storageError} onClick={onReview} data-testid="review-payment" aria-describedby={hasLines && !status.storageError ? undefined : 'pay-why'}>
            <span>{pending ? 'Resume payment' : 'Review payment'}</span>
            <span className="amt"><span className="num">{formatINR(totals.total)}</span><kbd>F8</kbd></span>
          </button>
          {(!hasLines || status.storageError) && <span id="pay-why" className="sr">{status.storageError ? 'Payment is paused because the last save did not reach the server.' : 'Add an item before reviewing payment.'}</span>}
        </div>
      </div>
      {dlg === 'discount' && (
        <ApprovalDialog title="Apply a discount" description="Discounts need a manager's approval and a reason." confirmLabel="Apply discount"
          canConfirm={Number.isFinite(discValue) && discValue > 0} onClose={() => setDlg(null)}
          extra={<div style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
            <div className="seg" role="group" aria-label="Discount type">
              <button type="button" aria-pressed={disc.kind === 'percent'} onClick={() => setDisc({ kind: 'percent', text: '10' })}>% off</button>
              <button type="button" aria-pressed={disc.kind === 'fixed'} onClick={() => setDisc({ kind: 'fixed', text: '50' })}>₹ off</button>
            </div>
            <label className="field" style={{ flex: 1 }}><span>{disc.kind === 'percent' ? 'Percent off' : 'Rupees off'}</span>
              <input className="input num" inputMode="decimal" value={disc.text} onChange={(e) => setDisc({ ...disc, text: e.target.value })} />
            </label>
          </div>}
          onConfirm={(reason, approvedBy, managerPin) => R.applyDiscount(ctx, order.id, { kind: disc.kind, value: discValue, reason, approvedBy }, managerPin)} />
      )}
      {dlg === 'void' && (
        <ApprovalDialog title="Void this order" danger description={order.lines.some((l) => l.sentQty > 0) ? 'The kitchen gets a VOID ticket so they stop making it. The order stays on record.' : 'Nothing was sent to the kitchen. The order stays on record as voided.'}
          confirmLabel="Void order" onClose={() => setDlg(null)}
          onConfirm={async (reason, approvedBy, managerPin) => { await R.voidOrder(ctx, { orderId: order.id, reason, approvedBy, opId: newId('op'), ...(managerPin ? { managerPin } : {}) }); toast('Order voided.'); }} />
      )}
      {dlg === 'held' && (
        <Dialog title="Held orders" description="Resume one to bring its lines back to the register." onClose={() => setDlg(null)}>
          {held.map((h) => (
            <div className="issue" key={h.id} style={{ gridTemplateColumns: '1fr auto' }}>
              <span><b>{h.token ? `Token ${h.token}` : 'No token yet'}</b> · {itemCount(h)} items · <span className="num">{formatINR(orderTotals(liveLines(h), DEMO_TAX, h.discount).total)}</span><br />
                <span className="hint">{liveLines(h).map((l) => `${l.qty}× ${l.name}`).join(', ')} · held {formatTime(h.updatedAt)}</span></span>
              <button type="button" className="btn primary" onClick={() => run(async () => { await R.resumeOrder(ctx, h.id); setDlg(null); announce('Held order resumed.'); })}>Resume</button>
            </div>
          ))}
          {held.length === 0 && <p className="hint">No held orders.</p>}
        </Dialog>
      )}
    </aside>
  );
}

function BillLine({ line: l, menuItem, locked, fresh, onEdit, orderId }: { line: OrderLine; menuItem: MenuItem | undefined; locked: boolean; fresh: boolean; onEdit: () => void; orderId: string }) {
  const actor = useActor();
  const ref = useRef<HTMLDivElement>(null);
  const prevQty = useRef<number | null>(null);
  useEffect(() => {
    if ((prevQty.current === null && fresh) || (prevQty.current !== null && prevQty.current !== l.qty)) { pulse(ref.current); ref.current?.scrollIntoView({ block: 'nearest' }); }
    prevQty.current = l.qty;
  }, [l.qty]); // eslint-disable-line react-hooks/exhaustive-deps
  const mods = [l.variantName, ...l.modifiers.map((m) => (m.price ? `${m.name} +${formatPrice(m.price)}` : m.name))].filter(Boolean) as string[];
  const pendingQty = l.qty - l.sentQty;
  const editable = l.sentQty === 0 && !locked && l.qty > 0;
  // Explicit pricing rule: a line keeps the price it was added at. If the menu has changed since, say so.
  const today = menuItem ? (menuItem.variants.find((v) => v.id === l.variantId)?.price ?? menuItem.price) : l.unitPrice;
  const repriced = l.qty > 0 && today !== l.unitPrice;
  const change = (qty: number) => R.changeQty({ actor }, orderId, l.id, qty).then(() => announce(qty === 0 ? `${l.name} removed.` : `${l.name}, quantity ${qty}.`)).catch((e) => toast(errorText(e), 'bad'));
  const body = <>
    <span className="bl-name">{l.name}{editable && <Icon name="edit" size={15} />}</span>
    {mods.length > 0 && <span className="bl-mods">{mods.join(' · ')}</span>}
    {l.note && <span className="bl-note">“{l.note}”</span>}
    {repriced && <span className="bl-tags"><span className="tag pend" data-testid="price-note">Added at {formatPrice(l.unitPrice)} · menu now {formatPrice(today)}</span></span>}
    {(l.sentQty > 0 || pendingQty < 0) && (
      <span className="bl-tags">
        {l.sentQty > 0 && <span className="tag">Sent {l.sentQty}</span>}
        {pendingQty > 0 && l.sentQty > 0 && <span className="tag pend">+{pendingQty} not sent</span>}
        {pendingQty < 0 && <span className="tag pend">Cancel {-pendingQty} not sent</span>}
      </span>
    )}
  </>;
  return (
    <div ref={ref} className={`bl ${l.qty === 0 ? 'cancelled' : ''}`} data-testid={`line-${l.name}`}>
      {editable
        ? <button type="button" className="bl-item" onClick={onEdit} aria-label={`${l.name}${mods.length ? `, ${mods.join(', ')}` : ''}${l.note ? `, note ${l.note}` : ''}. Edit options and note`}>{body}</button>
        : <div className="bl-item">{body}</div>}
      <div className="stepper" role="group" aria-label={`${l.name} quantity ${l.qty}`}>
        <button type="button" aria-label={`One less ${l.name}`} disabled={locked || l.qty === 0} onClick={() => void change(l.qty - 1)}><Icon name="minus" size={18} /></button>
        <span className="n" data-testid="qty">{l.qty}</span>
        <button type="button" aria-label={`One more ${l.name}`} disabled={locked} onClick={() => void change(l.qty + 1)}><Icon name="plus" size={18} /></button>
      </div>
      <span className="bl-amt">{formatINR(lineGross(l))}</span>
    </div>
  );
}

/** What the kitchen has for this order, from the same live ticket records the kitchen screen updates. */
function KitchenState({ tickets, unsent }: { tickets: KitchenTicket[]; unsent: number }) {
  const label = (s: KitchenTicket['status']) => (s === 'new' ? 'waiting' : s === 'preparing' ? 'preparing' : 'ready');
  const parts = (['food', 'drinks'] as const).map((st) => {
    const t = [...tickets].reverse().find((x) => x.station === st && (x.kind === 'new' || x.kind === 'addition'));
    return t ? `${st === 'food' ? 'Food' : 'Drinks'} ${label(t.status)}` : null;
  }).filter(Boolean);
  return (
    <p className="kq-state" data-testid="kitchen-state">
      <Icon name="kitchen" size={16} />
      <span>In kitchen: {parts.join(' · ') || 'sent'}</span>
      {unsent > 0 && <span className="tag pend">{unsent} change{unsent === 1 ? '' : 's'} not sent</span>}
    </p>
  );
}

/** Dismissible walkthrough for the canonical sample order. Steps tick themselves off from real data. */
function Guide({ order }: { order: Order | undefined }) {
  const settings = useLiveQuery(() => R.getSettings(), []);
  const sales = useLiveQuery(() => getDb().sales.count(), []) ?? 0;
  const tickets = useLiveQuery(() => getDb().tickets.count(), []) ?? 0;
  const [open, setOpen] = useState(false);
  if (!settings || settings.guideDismissed) return null;
  const has = (n: string, pred: (l: OrderLine) => boolean = () => true) => !!order?.lines.some((l) => l.name === n && l.qty > 0 && pred(l));
  const steps: [boolean, string][] = [
    [true, 'Open the shift'],
    [has('Chai', (l) => l.qty >= 2) || sales > 0, 'Add 2 Chai: tap it twice, or type chai and press Enter twice'],
    [has('Cold Coffee', (l) => l.modifiers.some((m) => m.name === 'Less ice')) || sales > 0, 'Cold Coffee, Regular, with Less ice: type cc'],
    [has('Paneer Sandwich', (l) => /cut in half/i.test(l.note)) || sales > 0, 'Paneer Sandwich, then tap it in the order and add the note Cut in half'],
    [tickets > 0, 'Send to kitchen (Ctrl + Enter)'],
    [sales > 0, 'Review payment (F8): ₹430.50, take ₹500 cash, give ₹69.50 change'],
  ];
  const done = steps.filter(([d]) => d).length;
  const next = steps.find(([d]) => !d);
  return (
    <div className="guide" data-testid="guide">
      <span className="gi">Sample order {done}/{steps.length}</span>
      <span className="gt">{next ? <><b>Next:</b> {next[1]}</> : <b>Done. Open Kitchen in a second tab, then close the shift.</b>}</span>
      <button type="button" className="btn ghost sm" aria-expanded={open} aria-controls="guide-steps" onClick={() => setOpen((o) => !o)}>{open ? 'Hide steps' : 'All steps'}</button>
      <button type="button" className="iconbtn ghost" aria-label="Dismiss the sample order guide" onClick={() => void R.saveSettings({ guideDismissed: true })}><Icon name="close" size={18} /></button>
      {open && (
        <ol id="guide-steps">
          {steps.map(([d, label]) => <li key={label} className={d ? 'done' : ''}><Icon name={d ? 'check' : 'arrowRight'} size={18} /><span>{label}{d ? <span className="sr"> (done)</span> : ''}</span></li>)}
        </ol>
      )}
    </div>
  );
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const rows: [string, React.ReactNode][] = [
    ['Search items', <><kbd>/</kbd> or just start typing</>],
    ['Move through results', <><kbd>↑</kbd> <kbd>↓</kbd></>],
    ['Add the highlighted item', <kbd>Enter</kbd>],
    ['Item options and note', <><kbd>Shift</kbd> + <kbd>Enter</kbd></>],
    ['Send to kitchen', <><kbd>Ctrl</kbd> + <kbd>Enter</kbd></>],
    ['Review payment', <kbd>F8</kbd>],
    ['Close a drawer or dialog', <kbd>Esc</kbd>],
  ];
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} description="None of these complete a payment. Confirming cash always needs the button.">
      <dl className="kv">{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd style={{ fontWeight: 500 }}>{v}</dd></div>)}</dl>
    </Dialog>
  );
}
