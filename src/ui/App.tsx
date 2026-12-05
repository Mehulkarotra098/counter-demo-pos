import { useLiveQuery } from '../client/live';
import { useEffect, useState } from 'react';
import { startSync } from '../client/mirror';
import { clientOutlet, setClientOutlet } from '../client/outlet';
import { getDb } from '../db/db';
import * as R from '../client/api';
import { formatTime } from '../domain/businessDate';
import { formatINR } from '../domain/money';
import { Icon, Logo, type IconName } from './components/icons';
import { PrintHost } from './components/Receipt';
import { Announcer, Toasts } from './components/ui';
import { CloseShiftScreen } from './screens/CloseShift';
import { KitchenScreen } from './screens/Kitchen';
import { MenuScreen } from './screens/Menu';
import { OrdersScreen } from './screens/Orders';
import { RegisterScreen } from './screens/Register';
import { SettingsScreen } from './screens/Settings';
import { people, setRole, useActor, useStatus } from './store';

const ROUTES = ['register', 'orders', 'kitchen', 'close', 'menu', 'settings'] as const;
type Route = (typeof ROUTES)[number];
function parseHash(): { route: Route; arg?: string } {
  const [, r, arg] = location.hash.split('?')[0]!.split('/');
  const route = (ROUTES as readonly string[]).includes(r ?? '') ? (r as Route) : 'register';
  return { route, ...(arg ? { arg } : {}) };
}
const TITLES: Record<Route, string> = { register: 'Register', kitchen: 'Kitchen', orders: 'Orders', close: 'Close shift', menu: 'Menu', settings: 'Settings' };

export function App({ outlet }: { outlet: string }) {
  // Before anything talks to the server: this tab is the register of the restaurant in the URL.
  useState(() => { setClientOutlet(outlet); return outlet; });
  const [ready, setReady] = useState<'loading' | 'ok' | string>('loading');
  const [loc, setLoc] = useState(parseHash());
  useEffect(() => {
    const on = () => setLoc(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    // Load the outlet's data from the server, then keep this device's copy live.
    startSync().then(() => setReady('ok')).catch(() => {
      setReady("This device couldn't reach the Counter server, so nothing can be shown or saved yet. Check the internet connection.");
    });
  }, []);
  useEffect(() => { document.title = `${TITLES[loc.route]} · ${clientOutlet().name} · Counter Demo`; }, [loc.route]);

  if (ready === 'loading') return <div className="page" aria-busy="true" />;
  if (ready !== 'ok') return <ServerUnreachable message={ready} />;
  return (
    <div className="app">
      <Rail route={loc.route} />
      <div className="work">
        <WorkspaceHeader route={loc.route} />
        <main id="main">
          {loc.route === 'register' && <RegisterScreen />}
          {loc.route === 'kitchen' && <KitchenScreen />}
          {loc.route === 'orders' && <OrdersScreen selectedId={loc.arg} />}
          {loc.route === 'close' && <CloseShiftScreen />}
          {loc.route === 'menu' && <MenuScreen />}
          {loc.route === 'settings' && <SettingsScreen />}
        </main>
      </div>
      <Toasts />
      <Announcer />
      <PrintHost />
    </div>
  );
}

function Rail({ route }: { route: Route }) {
  const issues = useLiveQuery(async () => (await getDb().issues.where('status').equals('open').count()) + (await getDb().tenders.where('status').equals('pending').count()), []) ?? 0;
  const item = (r: Route, icon: IconName, label: string, extra?: React.ReactNode) => (
    <a className="nav" href={`#/${r}`} aria-current={route === r ? 'page' : undefined}>
      <Icon name={icon} size={20} /><span>{label}</span>{extra}
    </a>
  );
  return (
    <nav className="rail" aria-label="Main">
      <a className="rail-mark" href="/" aria-label="Counter Demo: all restaurants"><Logo size={34} /></a>
      {item('register', 'register', 'Register')}
      {item('orders', 'orders', 'Orders')}
      {item('kitchen', 'kitchen', 'Kitchen')}
      {item('close', 'shift', 'Shift', issues > 0 ? <span className="badge" aria-label={`${issues} open ${issues === 1 ? 'issue' : 'issues'}`}>{issues}</span> : null)}
      {item('menu', 'menu', 'Menu')}
      <span className="spacer" />
      {item('settings', 'settings', 'Settings')}
    </nav>
  );
}

/** Outlet, register and only the statuses the app can actually observe, each with words beside its dot. */
function WorkspaceHeader({ route }: { route: Route }) {
  const actor = useActor();
  const status = useStatus();
  const reg = useLiveQuery(() => R.getRegister(), []);
  const shift = useLiveQuery(() => R.getOpenShift().then((s) => s ?? null), []);
  const lastSale = useLiveQuery(() => getDb().sales.orderBy('createdAt').last(), []);
  return (
    <header className="wh">
      <div className="wh-where">
        <a className="wh-outlet" href="/" title="Switch restaurant"><span className="dot" style={{ background: clientOutlet().accent }} aria-hidden="true" /><b>{reg?.outletName ?? clientOutlet().name}</b><span className="sr"> (switch restaurant)</span></a>
        <span className="reg">Register {reg?.label ?? 'R1'}</span>
        <span className="demo-tag" title="Synthetic data. Not for real sales.">Demo</span>
      </div>
      {route === 'register' && lastSale && (
        <a className="wh-last" href={`#/orders/${lastSale.orderId}`} title="Open the last sale to reprint or check it">
          <Icon name="receipt" size={18} /><span>Last sale {lastSale.receiptNo} · {formatTime(lastSale.createdAt)}</span>
        </a>
      )}
      <div className="status" aria-label="Status">
        {shift
          ? <span className="ok" title={`Opened ${formatTime(shift.openedAt)} by ${shift.openedBy}, float ${formatINR(shift.openingFloat)}`}><span className="dot" />Shift open</span>
          : <span className="warn"><span className="dot" />No shift open</span>}
        <ConnectionPill />
        {status.storageError
          ? <span className="bad" role="status" data-testid="storage-status" title={status.storageError}><Icon name="alert" size={16} />Needs attention: not saving</span>
          : <span className="opt opt2" title="Every order, sale and shift is saved to the server (Neon Postgres) as soon as it happens, and every register and kitchen screen sees it." data-testid="storage-status"><Icon name="device" size={16} />Saved to server</span>}
      </div>
      <label><span className="sr">Signed in as</span>
        <select className="rolesel" value={actor.role} onChange={(e) => setRole(e.target.value === 'manager' ? 'manager' : 'cashier')} data-testid="role">
          <option value="cashier">{people().cashier.name.replace(' (demo cashier)', '')} · Cashier</option>
          <option value="manager">{people().manager.name.replace(' (demo manager)', '')} · Manager</option>
        </select>
      </label>
    </header>
  );
}

/** The header's live-link status: only what this device actually observed from the server. */
function ConnectionPill() {
  const status = useStatus();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t); }, []);
  const ago = status.lastSyncAt ? Math.max(0, Math.round((Date.now() - status.lastSyncAt) / 1000)) : null;
  if (status.connection === 'paused') {
    return <span className="opt3" title="No taps and no new orders for 30 minutes, so this screen stopped checking the server. Tap anywhere to resume." data-testid="live-status"><Icon name="offline" size={16} />Paused · tap to resume</span>;
  }
  if (status.connection === 'retrying' || !status.online) {
    return <span className="opt3 warn" role="status" title="This device can't reach the server right now. It keeps retrying. Nothing new can be saved until it reconnects." data-testid="live-status"><Icon name="offline" size={16} />Reconnecting…</span>;
  }
  return (
    <span className="opt3" title={`Live: changes from every register and kitchen screen appear within about 2 seconds.${ago !== null ? ` Last checked ${ago}s ago.` : ''}`} data-testid="live-status">
      <Icon name="online" size={16} />Live
    </span>
  );
}

function ServerUnreachable({ message }: { message: string }) {
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="card stack" style={{ maxWidth: 520 }} role="alert">
        <Logo size={40} />
        <h1>Can't reach the Counter server</h1>
        <p>{message}</p>
        <p>Nothing was recorded on this device. Orders, sales and shifts are kept on the server, so once the connection is back everything is exactly where it was.</p>
        <button className="btn primary" onClick={() => location.reload()} style={{ justifySelf: 'start' }}>Try again</button>
      </div>
    </div>
  );
}
