'use client';
import { useEffect, useState } from 'react';
import type { OutletSummary } from '../server/dashboard';
import { Icon, Logo } from '../ui/components/icons';
import { ago, compactINR, istTime } from '../ui/format';

/**
 * The front door: every demo restaurant with how its day is going, a way into its register and kitchen, and the
 * owner dashboard. Refreshes every 20 seconds while the page is visible.
 */
export function Home({ initial }: { initial: OutletSummary[] | null }) {
  const [outlets, setOutlets] = useState(initial);
  const [error, setError] = useState(initial ? '' : "Couldn't reach the server just now. Retrying…");
  const [building, setBuilding] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/api/outlets', { cache: 'no-store' });
        const b = await r.json();
        if (!b.ok) throw new Error(b.message);
        if (!stop) { setOutlets(b.outlets); setError(''); }
      } catch {
        if (!stop) setError("Couldn't reach the server just now. Retrying…");
      }
    };
    const loop = async () => {
      await load();
      // Stop refreshing an unattended page after 30 minutes, so it doesn't keep the database awake.
      if (!stop && Date.now() - started < 30 * 60_000) timer = setTimeout(loop, 20_000);
    };
    timer = setTimeout(loop, 20_000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => { stop = true; clearTimeout(timer); clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const unbuilt = outlets?.filter((o) => !o.builtAt) ?? [];
  const build = async () => {
    setBuilding(true);
    try {
      const r = await fetch('/api/admin/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rebuild', outlet: 'all' }) });
      await r.json();
      const o = await (await fetch('/api/outlets', { cache: 'no-store' })).json();
      if (o.ok) setOutlets(o.outlets);
    } finally {
      setBuilding(false);
    }
  };

  const today = outlets?.reduce((a, o) => ({ sales: a.sales + o.todaySales, orders: a.orders + o.todayOrders, open: a.open + (o.open ? 1 : 0) }), { sales: 0, orders: 0, open: 0 });

  return (
    <div className="home">
      <header className="home-top">
        <a className="home-brand" href="/" aria-label="Counter Demo home"><Logo size={30} /><span>Counter Demo</span></a>
        <span className="demo-tag" title="Made-up restaurants, staff and sales">Demo data</span>
        <nav className="home-nav" aria-label="Main">
          <a className="btn primary" href="/admin"><Icon name="orders" size={18} />Owner dashboard</a>
        </nav>
      </header>

      <main id="main" className="home-main">
        <section className="home-hero" aria-labelledby="home-title">
          <p className="eyebrow">Point of sale for Indian restaurants</p>
          <h1 id="home-title">Five restaurants, one live system</h1>
          <p className="lede">Each restaurant below has its own register, kitchen screen and menu. Every order is saved to the database the moment it is rung, and the owner dashboard reads them all together.</p>
          {today && (
            <dl className="home-today" aria-label="All restaurants today">
              <div><dt>Sales today</dt><dd>{compactINR(today.sales)}</dd></div>
              <div><dt>Orders</dt><dd>{today.orders.toLocaleString('en-IN')}</dd></div>
              <div><dt>Open now</dt><dd>{today.open} of {outlets!.length}</dd></div>
            </dl>
          )}
        </section>

        {error && <p className="home-error" role="status"><Icon name="offline" size={18} />{error}</p>}

        {unbuilt.length > 0 && (
          <section className="card home-build" aria-live="polite">
            <div>
              <h2>No trading history yet</h2>
              <p>{unbuilt.length === outlets!.length ? 'The demo restaurants have' : `${unbuilt.map((o) => o.name).join(', ')} ${unbuilt.length === 1 ? 'has' : 'have'}`} no orders yet. Build 35 days of history, played through the same engine the register uses. It takes about a minute.</p>
            </div>
            <button className="btn primary" onClick={build} disabled={building} aria-busy={building}>{building ? 'Building history…' : 'Build demo history'}</button>
          </section>
        )}

        <section aria-labelledby="restaurants-title">
          <h2 id="restaurants-title" className="sr">Restaurants</h2>
          <ul className="outlet-grid">
            {(outlets ?? []).map((o) => (
              <li key={o.slug} className="outlet-card" style={{ ['--accent' as string]: o.accent }}>
                <div className="oc-head">
                  <div>
                    <h3><a href={`/r/${o.slug}#/register`}>{o.name}</a></h3>
                    <p className="oc-where">{o.area}, {o.city} · {o.cuisine}</p>
                  </div>
                  {o.open
                    ? <span className="pill ok"><span className="live-dot" aria-hidden="true" />Open</span>
                    : <span className="pill">Closed</span>}
                </div>
                <p className="oc-tag">{o.tagline}</p>
                <dl className="oc-stats">
                  <div className="big"><dt>Today</dt><dd>{compactINR(o.todaySales)}</dd></div>
                  <div><dt>Orders</dt><dd>{o.todayOrders}</dd></div>
                  <div><dt>In kitchen</dt><dd>{o.queue}</dd></div>
                </dl>
                <p className="oc-last">{o.lastSaleAt ? <>Last sale {istTime(o.lastSaleAt)} · {ago(o.lastSaleAt)}</> : 'No sales yet'}</p>
                <div className="oc-actions">
                  <a className="btn primary" href={`/r/${o.slug}#/register`}><Icon name="register" size={18} />Register</a>
                  <a className="btn" href={`/r/${o.slug}#/kitchen`}><Icon name="kitchen" size={18} />Kitchen</a>
                  <a className="btn ghost" href={`/admin?outlet=${o.slug}`}>Dashboard</a>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="home-how" aria-labelledby="how-title">
          <h2 id="how-title">Try it on two screens</h2>
          <ol>
            <li><b>Open a register</b> and ring an order: search, tap, send to kitchen, take cash or UPI.</li>
            <li><b>Open the same restaurant's kitchen</b> on another device. The ticket arrives within about two seconds.</li>
            <li><b>Watch the owner dashboard.</b> Your sale joins the day's figures for that restaurant.</li>
          </ol>
        </section>
      </main>

      <footer className="home-foot">
        <p>All restaurants, people and sales here are made up. UPI and the manager PIN (2468) are simulated. Data is stored in Neon Postgres.</p>
        <p>Designed by U Scale</p>
      </footer>
    </div>
  );
}
