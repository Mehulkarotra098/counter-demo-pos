import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { download } from '../../db/exports';
import * as R from '../../db/repo';
import { formatDateTime } from '../../domain/businessDate';
import { Dialog } from '../components/ui';
import { errorText, statusStore, toast, useStatus } from '../store';

export function SettingsScreen() {
  const settings = useLiveQuery(() => R.getSettings(), []);
  const reg = useLiveQuery(() => R.getRegister(), []);
  const status = useStatus();
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number } | null>(null);
  const [exportedAt, setExportedAt] = useState<string | null>(() => { try { return localStorage.getItem('counter.lastExport'); } catch { return null; } });
  const [reset, setReset] = useState<null | 'clean' | 'example'>(null);
  useEffect(() => { navigator.storage?.estimate?.().then(setEstimate).catch(() => setEstimate(null)); }, []);
  if (!settings) return <div className="page" aria-busy="true" />;
  const save = (p: Partial<R.Settings>) => R.saveSettings(p).catch((e) => toast(errorText(e), 'bad'));
  const exportBackup = async () => {
    const b = await R.exportAll();
    download(`counter-demo-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(b, null, 1), 'application/json');
    const at = new Date().toISOString();
    setExportedAt(at);
    try { localStorage.setItem('counter.lastExport', at); } catch { /* reminder only */ }
  };
  const persist = async () => {
    if (!navigator.storage?.persist) { toast('This browser does not support persistent storage. Export backups regularly.', 'warn'); return; }
    try {
      const granted = await navigator.storage.persist();
      statusStore.set({ persisted: granted });
      toast(granted ? 'The browser will keep this data unless you clear it yourself.' : 'The browser said no. Data may be cleared if the device runs low on space, so export backups.', granted ? undefined : 'warn');
    } catch (e) { toast(errorText(e), 'bad'); }
  };
  const mb = (b?: number) => (b === undefined ? '?' : `${(b / 1048576).toFixed(1)} MB`);
  return (
    <div className="page">
      <div className="page-h"><div><h1>Settings</h1><p className="sub">This demo stores everything in this browser profile. A different browser or a cleared browser starts empty until you restore a backup.</p></div></div>
      <div className="close-grid">
        <div className="stack">
          <section className="card stack">
            <h2 className="sec-title">This register</h2>
            <dl className="kv"><dt>Outlet</dt><dd>{reg?.outletName}</dd><dt>Register</dt><dd>{reg?.label}</dd><dt>Internal ID</dt><dd style={{ fontSize: 12 }}>{reg?.registerId}</dd><dt>Scope</dt><dd>One outlet, one billing register</dd></dl>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Receipts and display</h2>
            <div className="field"><span>Default receipt width</span><div className="seg" role="group" aria-label="Receipt width"><button aria-pressed={settings.receiptWidth === 80} onClick={() => save({ receiptWidth: 80 })}>80 mm</button><button aria-pressed={settings.receiptWidth === 58} onClick={() => save({ receiptWidth: 58 })}>58 mm</button></div></div>
            <div className="field"><span>Menu density</span><div className="seg" role="group" aria-label="Menu density"><button aria-pressed={settings.density === 'compact'} onClick={() => save({ density: 'compact', images: false })}>Compact (busy counter)</button><button aria-pressed={settings.density === 'roomy'} onClick={() => save({ density: 'roomy', images: true })}>Roomy with pictures</button></div></div>
            <div className="field"><span>Guided sample order</span><button className="btn" style={{ justifySelf: 'start' }} onClick={() => save({ guideDismissed: !settings.guideDismissed })}>{settings.guideDismissed ? 'Show the guide again' : 'Hide the guide'}</button></div>
            <p className="hint">Tax: synthetic 5% exclusive, for the demo only. A real outlet's GST, invoice series and FSSAI details must be set up and approved before any live billing.</p>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Keyboard</h2>
            <dl className="kv"><dt>Focus menu search</dt><dd><kbd>/</kbd></dd><dt>Move through results</dt><dd><kbd>↑</kbd> <kbd>↓</kbd></dd><dt>Add the highlighted item</dt><dd><kbd>Enter</kbd></dd><dt>Item options and note</dt><dd><kbd>Shift</kbd> + <kbd>Enter</kbd></dd><dt>Send to kitchen</dt><dd><kbd>Ctrl</kbd> + <kbd>Enter</kbd></dd><dt>Review payment</dt><dd><kbd>F8</kbd></dd></dl>
            <p className="hint">Shortcuts never complete a payment. Taking cash needs the button on the payment screen.</p>
          </section>
        </div>
        <div className="stack">
          <section className="card stack">
            <h2 className="sec-title">Storage and backup</h2>
            <dl className="kv">
              <dt>Offline app</dt><dd>{status.swState === 'ready' ? 'Cached, works offline' : status.swState === 'installing' ? 'Caching…' : status.swState === 'unsupported' ? 'Not available here' : 'Caching failed'}</dd>
              <dt>Persistent storage</dt><dd>{status.persisted === null ? 'Not requested' : status.persisted ? 'Granted' : 'Not granted'}</dd>
              <dt>Used</dt><dd>{estimate ? `${mb(estimate.usage)} of ${mb(estimate.quota)}` : 'Unknown'}</dd>
              <dt>Last backup export</dt><dd>{exportedAt ? formatDateTime(exportedAt) : 'Never'}</dd>
            </dl>
            {status.storageError && <div className="banner bad" role="alert">{status.storageError}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={persist} data-testid="persist">Ask the browser to keep this data</button>
              <button className="btn dark" onClick={exportBackup} data-testid="export-backup">Export backup (JSON)</button>
              <label className="btn">Restore a backup
                <input type="file" accept="application/json,.json" className="sr" onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (!f) return;
                  if (!confirm('Restoring replaces everything on this device with the backup. Continue?')) return;
                  try { await R.restoreAll(JSON.parse(await f.text())); toast('Backup restored.'); location.hash = '#/register'; } catch (er) { toast(errorText(er), 'bad'); }
                }} />
              </label>
            </div>
            {status.needRefresh && <div className="banner warn">A new version is ready. <button className="btn" onClick={() => status.updateSW?.(true)}>Reload when quiet</button></div>}
          </section>
          <section className="card stack">
            <h2 className="sec-title">Demo data</h2>
            <p>Start again with the sample menu only, or load an example day: a closed shift from yesterday with cash and UPI sales, a discount, a void, a refund and a ₹20 cash variance.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => setReset('clean')} data-testid="reset-clean">Start clean</button>
              <button className="btn" onClick={() => setReset('example')} data-testid="reset-example">Load example day</button>
            </div>
            <p className="hint">Both erase every order, sale and shift on this device. You'll be asked to export a backup first.</p>
          </section>
          <section className="card stack">
            <h2 className="sec-title">Product preview</h2>
            <p>A 3D view of the real screens on a counter, kitchen tablet and receipt printer (concept hardware). It's kept out of the cashier's path.</p>
            <a className="btn" href="#/showcase" style={{ justifySelf: 'start', textDecoration: 'none' }}>Open the 3D preview</a>
          </section>
        </div>
      </div>
      {reset && <ResetDialog mode={reset} onExport={exportBackup} exported={!!exportedAt} onClose={() => setReset(null)} />}
    </div>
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
    <Dialog title={mode === 'clean' ? 'Start clean?' : 'Load the example day?'} description="This erases all orders, sales, shifts and kitchen tickets on this device." onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn danger" disabled={typed !== 'RESET' || busy} onClick={go} data-testid="reset-confirm">{busy ? 'Resetting…' : 'Erase and continue'}</button>
    </>}>
      <div className="stack">
        <div className={`banner ${exported ? 'ok' : 'warn'}`}>{exported ? 'A backup was exported on this device.' : 'You have not exported a backup yet.'} <button className="btn" onClick={() => void onExport()}>Export backup now</button></div>
        <label className="field"><span>Type RESET to confirm</span><input className="input" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} autoFocus data-testid="reset-type" /></label>
      </div>
    </Dialog>
  );
}
