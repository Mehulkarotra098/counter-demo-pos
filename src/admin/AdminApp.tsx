'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SHOWCASE, outletBySlug } from '../domain/outlets';
import type { Dashboard, RangeKey } from '../server/dashboard';
import { Icon, Logo, type IconName } from '../ui/components/icons';
import { ago, istTime } from '../ui/format';
import { useTick } from './charts';
import { Cash, Daily, Items, Live, Overview, Restaurants } from './sections';

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'chart' },
  { id: 'restaurants', label: 'Restaurants', icon: 'register' },
  { id: 'daily', label: 'Daily report', icon: 'receipt' },
  { id: 'live', label: 'Live sales', icon: 'online' },
  { id: 'items', label: 'Menu & dishes', icon: 'menu' },
  { id: 'cash', label: 'Cash & exceptions', icon: 'cash' },
];
const RANGE_LABELS: [RangeKey, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', '7 days'], ['30d', '30 days']];
const REFRESH_MS = 15_000;
const IDLE_MS = 30 * 60_000;

const sectionFromHash = () => {
  const h = typeof location === 'undefined' ? '' : location.hash.replace(/^#\/?/, '');
  return SECTIONS.some((s) => s.id === h) ? h : 'overview';
};

/**
 * The owner's panel: every restaurant's day, week and month from the same ledger the registers write. One request
 * returns everything for the chosen period and restaurant; each section is a view of it. While the period includes
 * today it refreshes every 15 seconds (paused when the tab is hidden, and after 30 idle minutes).
 */
export function AdminApp({ initial, range: initialRange, outlet: initialOutlet }: { initial: Dashboard | null; range: RangeKey; outlet: string }) {
  const [data, setData] = useState(initial);
  const [range, setRange] = useState<RangeKey>(initialRange);
  const [outlet, setOutlet] = useState(initialOutlet);
  const [section, setSection] = useState('overview');
  const [state, setState] = useState<'live' | 'loading' | 'error' | 'paused'>(initial ? 'live' : 'loading');
  const [updatedAt, setUpdatedAt] = useState(initial ? Date.now() : 0);
  const [rebuild, setRebuild] = useState<'idle' | 'confirm' | 'running' | string>('idle');
  const lastActive = useRef(Date.now());
  const req = useRef(0);
  useTick(5000);

  useEffect(() => {
    setSection(sectionFromHash());
    const on = () => setSection(sectionFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const load = useCallback(async (r: RangeKey, o: string, quiet = false) => {
    const n = ++req.current;
    if (!quiet) setState('loading');
    try {
      const res = await fetch(`/api/admin/dashboard?range=${r}&outlet=${encodeURIComponent(o)}`, { cache: 'no-store' });
      const b = await res.json();
      if (!b.ok) throw new Error(b.message);
      if (n !== req.current) return;
      setData(b.dashboard);
      setUpdatedAt(Date.now());
      setState('live');
    } catch {
      if (n === req.current) setState('error');
    }
  }, []);

  // Filters live in the URL, so a view can be bookmarked or shared.
  const choose = (r: RangeKey, o: string) => {
    setRange(r); setOutlet(o);
    const u = new URL(location.href);
    u.searchParams.set('range', r);
    if (o === 'all') u.searchParams.delete('outlet'); else u.searchParams.set('outlet', o);
    history.replaceState(null, '', u);
    load(r, o);
  };
  useEffect(() => { if (!initial) load(range, outlet); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep today's figures moving while someone is watching.
  useEffect(() => {
    if (range === 'yesterday') return;
    const mark = () => { const was = Date.now() - lastActive.current > IDLE_MS; lastActive.current = Date.now(); if (was) load(range, outlet, true); };
    const t = setInterval(() => {
      if (document.hidden) return;
      if (Date.now() - lastActive.current > IDLE_MS) { setState('paused'); return; }
      load(range, outlet, true);
    }, REFRESH_MS);
    const vis = () => { if (!document.hidden) load(range, outlet, true); };
    document.addEventListener('visibilitychange', vis);
    for (const ev of ['pointerdown', 'keydown', 'scroll'] as const) window.addEventListener(ev, mark, { passive: true });
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); for (const ev of ['pointerdown', 'keydown', 'scroll'] as const) window.removeEventListener(ev, mark); };
  }, [range, outlet, load]);

  const doRebuild = async () => {
    setRebuild('running');
    try {
      const res = await fetch('/api/admin/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rebuild', outlet }) });
      const b = await res.json();
      if (!b.ok) throw new Error(b.message);
      const skipped = (b.results as { skipped?: string }[]).filter((x) => x.skipped).length;
      setRebuild(skipped ? `Done. ${skipped} ${skipped === 1 ? 'restaurant was' : 'restaurants were'} rebuilt in the last 10 minutes, so ${skipped === 1 ? 'it was' : 'they were'} left as they were.` : 'Done: fresh history built.');
      await load(range, outlet);
    } catch (e) {
      setRebuild(`Couldn't rebuild: ${e instanceof Error ? e.message : 'the server did not answer'}.`);
    }
  };

  const pick = (slug: string) => { choose(range, slug); location.hash = '#overview'; window.scrollTo({ top: 0 }); };
  const scopeName = outlet === 'all' ? 'All restaurants' : outletBySlug(outlet)?.name ?? outlet;
  const current = SECTIONS.find((s) => s.id === section)!;

  return (
    <div className="adm">
      <aside className="adm-side" aria-label="Owner panel">
        <a className="adm-brand" href="/"><Logo size={30} /><span>Counter<small>Owner panel</small></span></a>
        <nav aria-label="Sections">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="adm-nav" aria-current={section === s.id ? 'page' : undefined}><Icon name={s.icon} size={20} /><span>{s.label}</span></a>
          ))}
        </nav>
        <div className="adm-side-foot">
          <a className="adm-nav" href="/"><Icon name="register" size={20} /><span>Registers</span></a>
          <div className="adm-demo">
            <p>Demo data</p>
            {rebuild === 'idle' && <button className="btn sm" onClick={() => setRebuild('confirm')}>Rebuild history…</button>}
            {rebuild === 'confirm' && (
              <div className="adm-confirm" role="group" aria-label="Confirm rebuild">
                <span>Replace {outlet === 'all' ? 'every restaurant’s' : `${scopeName}’s`} 35 days of history?</span>
                <button className="btn sm danger" onClick={doRebuild}>Rebuild</button>
                <button className="btn sm ghost" onClick={() => setRebuild('idle')}>Cancel</button>
              </div>
            )}
            {rebuild === 'running' && <p role="status" aria-live="polite">Playing 35 days through the engine… about a minute.</p>}
            {rebuild !== 'idle' && rebuild !== 'confirm' && rebuild !== 'running' && <p role="status">{rebuild} <button className="linkbtn" onClick={() => setRebuild('idle')}>OK</button></p>}
          </div>
        </div>
      </aside>

      <div className="adm-work">
        <header className="adm-head">
          <div className="adm-title">
            <h1>{current.label}</h1>
            <p>{scopeName}{data ? ` · ${data.range.label}` : ''}</p>
          </div>
          <label className="adm-section-pick"><span className="sr">Section</span>
            <select value={section} onChange={(e) => { location.hash = `#${e.target.value}`; }}>
              {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <div className="adm-filters">
            <div className="seg" role="group" aria-label="Period">
              {RANGE_LABELS.map(([k, l]) => <button key={k} aria-pressed={range === k} onClick={() => choose(k, outlet)}>{l}</button>)}
            </div>
            <label className="adm-outlet"><span className="sr">Restaurant</span>
              <select value={outlet} onChange={(e) => choose(range, e.target.value)}>
                <option value="all">All restaurants</option>
                {SHOWCASE.map((o) => <option key={o.slug} value={o.slug}>{o.name}, {o.city}</option>)}
              </select>
            </label>
            <LiveState state={state} updatedAt={updatedAt} range={range} onRefresh={() => { lastActive.current = Date.now(); load(range, outlet); }} />
          </div>
        </header>
        <main id="main" className="adm-main" aria-busy={state === 'loading'}>
          {!data ? (
            <div className="acard empty-state">{state === 'error' ? <p>Couldn't load the dashboard. <button className="btn sm" onClick={() => load(range, outlet)}>Try again</button></p> : <p>Loading the restaurants' figures…</p>}</div>
          ) : data.kpis.orders === 0 && data.prevKpis.orders === 0 && range !== 'today' ? (
            <div className="acard empty-state"><h2>No sales in this period</h2><p>Build the demo history (bottom of the menu) or ring a sale on a register.</p></div>
          ) : (
            <>
              {section === 'overview' && <Overview d={data} onPick={pick} />}
              {section === 'restaurants' && <Restaurants d={data} onPick={pick} />}
              {section === 'daily' && <Daily d={data} />}
              {section === 'live' && <Live d={data} />}
              {section === 'items' && <Items d={data} />}
              {section === 'cash' && <Cash d={data} />}
            </>
          )}
          <p className="adm-foot">Figures are computed from the registers' own records in Neon Postgres: sales, payments, refunds, voids, kitchen tickets and shift closes. Business days run to 4 am, IST. All restaurants and sales are demo data.{data ? ` Generated ${istTime(data.generatedAt)}.` : ''}</p>
        </main>
      </div>
    </div>
  );
}

function LiveState({ state, updatedAt, range, onRefresh }: { state: string; updatedAt: number; range: RangeKey; onRefresh: () => void }) {
  const when = updatedAt ? ago(new Date(updatedAt).toISOString()) : '';
  return (
    <div className="adm-live">
      {state === 'loading' && <span className="pill" role="status">Updating…</span>}
      {state === 'error' && <span className="pill warn" role="status"><Icon name="offline" size={16} />Can't reach the server</span>}
      {state === 'paused' && <span className="pill" role="status">Paused after 30 idle minutes</span>}
      {state === 'live' && (range === 'yesterday'
        ? <span className="pill" title={`Updated ${when}`}>Closed day</span>
        : <span className="pill ok" title={`Refreshes every 15 seconds. Updated ${when}.`}><span className="live-dot" aria-hidden="true" />Live · {when}</span>)}
      <button className="iconbtn ghost" onClick={onRefresh} aria-label="Refresh now" title="Refresh now"><Icon name="refresh" size={18} /></button>
    </div>
  );
}
