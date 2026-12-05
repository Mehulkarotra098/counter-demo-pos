import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { getDb } from '../db/db';
import * as R from '../db/repo';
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
import { PEOPLE, setRole, statusStore, useActor, useStatus } from './store';

const ROUTES = ['register', 'orders', 'kitchen', 'close', 'menu', 'settings'] as const;
type Route = (typeof ROUTES)[number];
function parseHash(): { route: Route; arg?: string } {
  const [, r, arg] = location.hash.split('?')[0]!.split('/');
  const route = (ROUTES as readonly string[]).includes(r ?? '') ? (r as Route) : 'register';
  return { route, ...(arg ? { arg } : {}) };
}
const TITLES: Record<Route, string> = { register: 'Register', kitchen: 'Kitchen', orders: 'Orders', close: 'Close shift', menu: 'Menu', settings: 'Settings' };

export function App() {
  const [ready, setReady] = useState<'loading' | 'ok' | string>('loading');
  const [loc, setLoc] = useState(parseHash());
  useEffect(() => {
    const on = () => setLoc(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    R.ensureSetup().then(() => setReady('ok')).catch((e: unknown) => {
      const msg = R.isQuotaError(e) ? 'The browser has no storage space left for this app.' : 'This browser blocked local storage (private window, blocked site data, or an embedded preview).';
      statusStore.set({ storageError: msg });
      setReady(msg);
    });
    navigator.storage?.persisted?.().then((p) => statusStore.set({ persisted: p ? true : null })).catch(() => {});
  }, []);
  useEffect(() => { document.title = `${TITLES[loc.route]} · Counter Demo`; }, [loc.route]);

  if (ready === 'loading') return <div className="page" aria-busy="true" />;
  if (ready !== 'ok') return <StorageBlocked message={ready} />;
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
      <a className="rail-mark" href="#/register" aria-label="Counter Demo: go to the register"><Logo size={34} /></a>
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
  useEffect(() => {
    const on = () => statusStore.set({ online: navigator.onLine });
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  return (
    <header className="wh">
      <div className="wh-where">
        <b>{reg?.outletName ?? 'Demo Café'}</b>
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
        <span className={`opt3 ${status.online ? '' : 'warn'}`} title="Browser connection hint. The demo saves everything on this device either way.">
          <Icon name={status.online ? 'online' : 'offline'} size={16} />{status.online ? 'Online' : 'Offline'}
        </span>
        {status.storageError
          ? <span className="bad" role="status" data-testid="storage-status" title={status.storageError}><Icon name="alert" size={16} />Needs attention: not saving</span>
          : <span className="opt opt2" title="Every order, sale and shift is saved in this browser profile as soon as it happens." data-testid="storage-status"><Icon name="device" size={16} />Saved on this device</span>}
        {status.swState === 'ready'
          ? <span className="ok opt2" title="The app is cached and opens without internet."><Icon name="check" size={16} />Offline-ready</span>
          : status.swState === 'installing' ? <span className="opt opt2">Caching for offline…</span> : null}
      </div>
      <label><span className="sr">Signed in as</span>
        <select className="rolesel" value={actor.role} onChange={(e) => setRole(e.target.value === 'manager' ? 'manager' : 'cashier')} data-testid="role">
          <option value="cashier">{PEOPLE.cashier.name.replace(' (demo cashier)', '')} · Cashier</option>
          <option value="manager">{PEOPLE.manager.name.replace(' (demo manager)', '')} · Manager</option>
        </select>
      </label>
    </header>
  );
}

function StorageBlocked({ message }: { message: string }) {
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="card stack" style={{ maxWidth: 520 }} role="alert">
        <Logo size={40} />
        <h1>Counter can't save on this device</h1>
        <p>{message}</p>
        <p>Nothing was recorded. Open the app in a normal browser window, allow site data for this address, and make sure the device has free space. If you exported a backup, restore it from Settings once storage works.</p>
        <button className="btn primary" onClick={() => location.reload()} style={{ justifySelf: 'start' }}>Try again</button>
      </div>
    </div>
  );
}
