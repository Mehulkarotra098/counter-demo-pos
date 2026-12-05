import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { getDb } from '../db/db';
import * as R from '../db/repo';
import { formatTime } from '../domain/businessDate';
import { formatINR } from '../domain/money';
import { PrintHost } from './components/Receipt';
import { Logo, Toasts } from './components/ui';
import { CloseShiftScreen } from './screens/CloseShift';
import { KitchenScreen } from './screens/Kitchen';
import { MenuScreen } from './screens/Menu';
import { OrdersScreen } from './screens/Orders';
import { RegisterScreen } from './screens/Register';
import { SettingsScreen } from './screens/Settings';
import { Showcase } from './screens/Showcase';
import { PEOPLE, setRole, statusStore, useActor, useStatus } from './store';

const ROUTES = ['register', 'kitchen', 'orders', 'close', 'menu', 'settings', 'showcase'] as const;
type Route = (typeof ROUTES)[number];
function parseHash(): { route: Route; arg?: string } {
  const [, r, arg] = location.hash.split('?')[0]!.split('/');
  const route = (ROUTES as readonly string[]).includes(r ?? '') ? (r as Route) : 'register';
  return { route, ...(arg ? { arg } : {}) };
}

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
  useEffect(() => {
    const titles: Record<Route, string> = { register: 'Register', kitchen: 'Kitchen', orders: 'Orders', close: 'Close shift', menu: 'Menu', settings: 'Settings', showcase: 'Preview' };
    document.title = `${titles[loc.route]} · Counter Demo`;
  }, [loc.route]);

  if (ready === 'loading') return <div className="page" aria-busy="true" />;
  if (ready !== 'ok') return <StorageBlocked message={ready} />;
  if (loc.route === 'showcase') return <Showcase />;
  return (
    <div className="shell">
      <TopBar route={loc.route} />
      <main id="main">
        {loc.route === 'register' && <RegisterScreen />}
        {loc.route === 'kitchen' && <KitchenScreen />}
        {loc.route === 'orders' && <OrdersScreen selectedId={loc.arg} />}
        {loc.route === 'close' && <CloseShiftScreen />}
        {loc.route === 'menu' && <MenuScreen />}
        {loc.route === 'settings' && <SettingsScreen />}
      </main>
      <Toasts />
      <PrintHost />
    </div>
  );
}

function TopBar({ route }: { route: Route }) {
  const actor = useActor();
  const status = useStatus();
  const shift = useLiveQuery(() => R.getOpenShift().then((s) => s ?? null), []);
  const issues = useLiveQuery(async () => (await getDb().issues.where('status').equals('open').count()) + (await getDb().tenders.where('status').equals('pending').count()), []) ?? 0;
  useEffect(() => {
    const on = () => statusStore.set({ online: navigator.onLine });
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  const link = (r: Route, label: string, extra?: React.ReactNode) => <a href={`#/${r}`} aria-current={route === r ? 'page' : undefined}><span className="lbl">{label}</span>{extra}</a>;
  return (
    <header className="topbar">
      <div className="brand"><Logo /> Counter <span className="pill demo">DEMO</span></div>
      <nav className="nav" aria-label="Main">
        {link('register', 'Register')}
        {link('kitchen', 'Kitchen')}
        {link('orders', 'Orders')}
        {link('close', 'Close shift', issues > 0 ? <span className="count" aria-label={`${issues} open issues`}>{issues}</span> : null)}
        {link('menu', 'Menu')}
        {link('settings', 'Settings')}
      </nav>
      <div className="right">
        <div className="status" aria-label="App status">
          {shift ? <span className="pill ok" title={`Opened ${formatTime(shift.openedAt)}, float ${formatINR(shift.openingFloat)}`}><span className="dot" /><span className="lbl">Shift open</span></span> : <span className="pill warn"><span className="dot" />No shift</span>}
          <span className={`pill ${status.online ? '' : 'warn'}`} title="Browser connection hint. The demo saves everything on this device either way."><span className="dot" />{status.online ? 'Online' : 'Offline'}</span>
          <span className="pill ok" title="Every order, sale and shift is saved in this browser profile as soon as it happens."><span className="lbl">Saved on device</span><span className="sr">All changes saved on this device</span></span>
          {status.swState === 'ready' && <span className="pill ok" title="The app is cached and opens without internet."><span className="lbl">Offline-ready</span></span>}
        </div>
        <label><span className="sr">Role</span>
          <select className="rolesel" value={actor.role} onChange={(e) => setRole(e.target.value === 'manager' ? 'manager' : 'cashier')} data-testid="role">
            <option value="cashier">{PEOPLE.cashier.name.replace(' (demo cashier)', '')} · Cashier</option>
            <option value="manager">{PEOPLE.manager.name.replace(' (demo manager)', '')} · Manager</option>
          </select>
        </label>
      </div>
    </header>
  );
}

function StorageBlocked({ message }: { message: string }) {
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center' }}>
      <div className="card stack" style={{ maxWidth: 520 }} role="alert">
        <h1 style={{ fontSize: 22 }}>Counter can't save on this device</h1>
        <p>{message}</p>
        <p>Nothing was recorded. Open the app in a normal browser window, allow site data for this address, and make sure the device has free space. If you exported a backup, restore it from Settings once storage works.</p>
        <button className="btn dark" onClick={() => location.reload()} style={{ justifySelf: 'start' }}>Try again</button>
      </div>
    </div>
  );
}
