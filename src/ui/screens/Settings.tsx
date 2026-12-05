import { useLiveQuery } from '../../client/live';
import { useEffect, useState } from 'react';
import { download } from '../../db/exports';
import * as R from '../../client/api';
import { clientOutlet } from '../../client/outlet';
import { formatDateTime } from '../../domain/businessDate';
import { Dialog } from '../components/ui';
import { errorText, toast, useStatus } from '../store';

export function SettingsScreen() {
  const settings = useLiveQuery(() => R.getSettings(), []);
  const reg = useLiveQuery(() => R.getRegister(), []);
  const status = useStatus();
  const [health, setHealth] = useState<{ ok: boolean; database?: string; ms?: number } | null>(null);
  const [exportedAt, setExportedAt] = useState<string | null>(() => { try { return localStorage.getItem('counter.lastExport'); } catch { return null; } });
  const [reset, setReset] = useState<null | 'clean' | 'example'>(null);
  const [restore, setRestore] = useState<null | { name: string; backup: R.Backup }>(null);
  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' }).then((r) => r.json()).then(setHealth).catch(() => setHealth({ ok: false }));
  }, []);
  if (!settings) return <div className="page" aria-busy="true" />;
  const shared = clientOutlet().showcase;
  const save = (p: Partial<R.Settings>) => R.saveSettings(p).catch((e) => toast(errorText(e), 'bad'));
  const exportBackup = async () => {
    const b = await R.exportAll();
    download(`counter-demo-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(b, null, 1), 'application/json');
    const at = new Date().toISOString();
    setExportedAt(at);
    try { localStorage.setItem('counter.lastExport', at); } catch { /* reminder only */ }
  };
  return (
    <div className="page">
      <div className="page-h"><div><h1>Settings</h1><p className="sub">Everything is saved on the server (Neon Postgres). Every phone, tablet or laptop that opens this address sees the same orders, kitchen queue and shift.</p></div></div>
      <div className="close-grid">
        <div className="stack">
          <section className="card stack">
            <h2 className="sec-title">This register</h2>
            <dl className="kv"><dt>Outlet</dt><dd>{reg?.outletName}</dd><dt>Register</dt><dd>{reg?.label}</dd><dt>Internal ID</dt><dd style={{ fontSize: 12 }}>{reg?.registerId}</dd><dt>Scope</dt><dd>One outlet, one billing register. Any number of devices can open it: they share the same register and cart, and any of them can show the kitchen queue.</dd></dl>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Receipts and display</h2>
            <div className="field"><span>Default receipt width</span><div className="seg" role="group" aria-label="Receipt width"><button type="button" aria-pressed={settings.receiptWidth === 80} onClick={() => save({ receiptWidth: 80 })}>80 mm</button><button type="button" aria-pressed={settings.receiptWidth === 58} onClick={() => save({ receiptWidth: 58 })}>58 mm</button></div></div>
            <div className="field"><span>Menu tiles</span><div className="seg" role="group" aria-label="Menu tiles"><button type="button" aria-pressed={settings.density !== 'compact'} onClick={() => save({ density: 'roomy', images: true })}>Standard, with pictures</button><button type="button" aria-pressed={settings.density === 'compact'} onClick={() => save({ density: 'compact', images: false })}>Compact, text only</button></div></div>
            <div className="field"><span>Guided sample order</span><button className="btn" style={{ justifySelf: 'start' }} onClick={() => save({ guideDismissed: !settings.guideDismissed })}>{settings.guideDismissed ? 'Show the guide again' : 'Hide the guide'}</button></div>
            <p className="hint">Tax: synthetic 5% exclusive, for the demo only. A real outlet's GST, invoice series and FSSAI details must be set up and approved before any live billing.</p>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Keyboard</h2>
            <dl className="kv"><dt>Search items</dt><dd><kbd>/</kbd> or start typing</dd><dt>Move through results</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd><dt>Add the highlighted item</dt><dd><kbd>Enter</kbd></dd><dt>Item options and note</dt><dd><kbd>Shift</kbd> + <kbd>Enter</kbd></dd><dt>Send to kitchen</dt><dd><kbd>Ctrl</kbd> + <kbd>Enter</kbd></dd><dt>Review payment</dt><dd><kbd>F8</kbd></dd></dl>
            <p className="hint">Shortcuts never complete a payment. Taking cash needs the button on the payment screen.</p>
          </section>
        </div>
        <div className="stack">
          <section className="card stack">
            <h2 className="sec-title">Server and backup</h2>
            <dl className="kv">
              <dt>Database</dt><dd data-testid="db-health">{health === null ? 'Checking…' : health.ok ? `${health.database}, reachable (${health.ms} ms)` : 'Not reachable right now'}</dd>
              <dt>This device</dt><dd>{status.connection === 'live' ? 'Live: changes from other devices arrive within about 2 seconds' : status.connection === 'paused' ? 'Paused after 30 idle minutes: tap anywhere to resume' : status.connection === 'retrying' ? 'Reconnecting…' : 'Connecting…'}</dd>
              <dt>Last backup export</dt><dd>{exportedAt ? `${formatDateTime(exportedAt)} (from this device)` : 'Never, from this device'}</dd>
            </dl>
            {status.storageError && <div className="banner bad" role="alert">{status.storageError}</div>}
            {shared ? <p className="hint">{clientOutlet().name} is a shared demo restaurant with a month of trading history. Its figures are in the <a href={`/admin?outlet=${clientOutlet().slug}`}>owner dashboard</a>, as a daily report you can download; backup and restore are off here.</p> : <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={exportBackup} data-testid="export-backup">Export backup (JSON)</button>
              <label className="btn">Restore a backup
                <input type="file" accept="application/json,.json" className="sr" data-testid="restore-file" onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (!f) return;
                  try { setRestore({ name: f.name, backup: R.readBackup(JSON.parse(await f.text())) }); } catch (er) { toast(errorText(er) || 'That file is not a Counter Demo backup.', 'bad'); }
                }} />
              </label>
            </div>
            <p className="hint">The backup is a JSON file of every table on the server. Restoring one replaces the data for every device using this demo.</p>
            </>}
          </section>
          <section className="card stack">
            <h2 className="sec-title">Shift close policy</h2>
            <label className="choice check" style={{ justifyContent: 'flex-start' }}>
              <input type="checkbox" checked={settings.pendingBlocksClose} onChange={(e) => save({ pendingBlocksClose: e.target.checked })} data-testid="policy-pending-blocks" style={{ width: 20, height: 20 }} />
              <span>Block closing the shift while a digital payment is pending</span>
            </label>
            <p className="hint">Off: a pending payment stays outside the totals and carries over in Needs follow-up. On: the manager must check or close it first. Either way the figures are the same.</p>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Demo data</h2>
            {shared ? <p>This restaurant keeps trading on its own through the day, so the kitchen and dashboard always have something to show. To start its history again, use <b>Rebuild history</b> in the <a href={`/admin?outlet=${clientOutlet().slug}`}>owner dashboard</a>.</p> : <>
            <p>Start again with the sample menu only, or load an example day: a closed shift from yesterday with cash and UPI sales, a discount, a void, a refund and a ₹20 cash variance.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => setReset('clean')} data-testid="reset-clean">Start clean</button>
              <button className="btn" onClick={() => setReset('example')} data-testid="reset-example">Load example day</button>
            </div>
            <p className="hint">Both erase every order, sale and shift on the server, for every device using this demo. You'll be asked to export a backup first.</p>
            </>}
          </section>
        </div>
      </div>
      {reset && <ResetDialog mode={reset} onExport={exportBackup} exported={!!exportedAt} onClose={() => setReset(null)} />}
      {restore && <RestoreDialog file={restore.name} backup={restore.backup} onExport={exportBackup} onClose={() => setRestore(null)} />}
    </div>
  );
}

/** Shows what a backup holds before anything on the server is replaced. */
function RestoreDialog({ file, backup, onExport, onClose }: { file: string; backup: R.Backup; onExport: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const n = (t: string) => backup.data[t]?.length ?? 0;
  const go = async () => {
    setBusy(true);
    try { await R.restoreAll(backup); toast('Backup restored.'); location.hash = '#/register'; onClose(); }
    catch (e) { toast(errorText(e), 'bad'); setBusy(false); }
  };
  return (
    <Dialog title="Restore this backup?" description={`${file} · exported ${formatDateTime(backup.exportedAt)}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn danger-solid" disabled={busy} onClick={go} data-testid="restore-confirm">{busy ? 'Restoring…' : 'Replace all data'}</button>
    </>}>
      <dl className="kv"><dt>Orders</dt><dd>{n('orders')}</dd><dt>Sales</dt><dd>{n('sales')}</dd><dt>Refunds</dt><dd>{n('refunds')}</dd><dt>Shifts</dt><dd>{n('shifts')}</dd><dt>Menu items</dt><dd>{n('menu')}</dd></dl>
      <div className="banner warn"><span>Everything on the server is replaced by the backup, for every device using this demo. Export a backup of the current data first if you may need it.</span><button type="button" className="btn sm" onClick={() => void onExport()}>Export current data</button></div>
    </Dialog>
  );
}

function ResetDialog({ mode, onExport, exported, onClose }: { mode: 'clean' | 'example'; onExport: () => Promise<void>; exported: boolean; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await R.resetDemo(mode); toast(mode === 'clean' ? 'Demo reset. Open a shift to start.' : 'Example day loaded. Open a shift to start today.'); location.hash = '#/register'; onClose(); }
    catch (e) { toast(errorText(e), 'bad'); setBusy(false); }
  };
  return (
    <Dialog title={mode === 'clean' ? 'Start clean?' : 'Load the example day?'} description="This erases all orders, sales, shifts and kitchen tickets on the server, for every device using this demo." onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn danger-solid" disabled={typed !== 'RESET' || busy} onClick={go} data-testid="reset-confirm">{busy ? 'Resetting…' : 'Erase and continue'}</button>
    </>}>
      <div className="stack">
        <div className={`banner ${exported ? 'ok' : 'warn'}`}>{exported ? 'A backup was exported from this device.' : 'You have not exported a backup from this device yet.'} <button className="btn" onClick={() => void onExport()}>Export backup now</button></div>
        <label className="field"><span>Type RESET to confirm</span><input className="input" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} data-autofocus data-testid="reset-type" /></label>
      </div>
    </Dialog>
  );
}
