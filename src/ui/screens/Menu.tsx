import { useLiveQuery } from '../../client/live';
import { useMemo, useState } from 'react';
import { SAMPLE_MENU_CSV as sampleCsv } from '../../data/sampleMenu';
import { getDb } from '../../db/db';
import { download } from '../../db/exports';
import * as R from '../../client/api';
import { guessMapping, MENU_FIELDS, parseCsv, previewMenuImport, REQUIRED_FIELDS, type MenuField } from '../../domain/csv';
import { formatPrice, parseRupees } from '../../domain/money';
import { normalize } from '../../domain/search';
import type { MenuItem } from '../../domain/types';
import { Icon } from '../components/icons';
import { Dialog } from '../components/ui';
import { errorText, toast, useActor } from '../store';

export function MenuScreen() {
  const [tab, setTab] = useState<'items' | 'import'>('items');
  return (
    <div className="page">
      <div className="page-h">
        <div><h1>Menu</h1><p className="sub">Mark items sold out, edit prices and aliases, or import a menu file. Bills already paid keep the prices they were sold at.</p></div>
        <div className="actions">
          <div className="seg" role="tablist" aria-label="Menu views">
            <button type="button" role="tab" aria-selected={tab === 'items'} onClick={() => setTab('items')}>Items</button>
            <button type="button" role="tab" aria-selected={tab === 'import'} onClick={() => setTab('import')} data-testid="tab-import">Import CSV</button>
          </div>
        </div>
      </div>
      {tab === 'items' ? <Items /> : <Import onDone={() => setTab('items')} />}
    </div>
  );
}

function Items() {
  const actor = useActor();
  const items = useLiveQuery(() => getDb().menu.orderBy('sort').toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<MenuItem | null>(null);
  const n = normalize(q);
  const shown = items.filter((i) => !n || normalize(`${i.name} ${i.category} ${i.aliases.join(' ')}`).includes(n));
  const run = (fn: () => Promise<unknown>) => fn().catch((e) => toast(errorText(e), 'bad'));
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div className="toolbar">
        <div className="searchbox"><Icon name="search" /><input className="input" placeholder="Find an item" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a menu item" /></div>
        <span className="hint">{items.length} items · {items.filter((i) => !i.available).length} sold out</span>
      </div>
      <div style={{ maxHeight: 'calc(100dvh - 260px)', overflow: 'auto', borderTop: '1px solid var(--line)' }}>
        <table className="tbl">
          <thead><tr><th scope="col">Item</th><th scope="col">Category</th><th scope="col">Station</th><th scope="col" className="n">Price</th><th scope="col">Aliases</th><th scope="col">Stock</th><th scope="col">Favourite</th><th scope="col"><span className="sr">Edit</span></th></tr></thead>
          <tbody>
            {shown.map((i) => (
              <tr key={i.id}>
                <td><b>{i.name}</b>{i.variants.length > 1 && <><br /><span className="hint">{i.variants.map((v) => `${v.name} ${formatPrice(v.price)}`).join(' · ')}</span></>}</td>
                <td>{i.category}</td>
                <td>{i.station}</td>
                <td className="n num">{formatPrice(i.price)}</td>
                <td className="hint">{i.aliases.join(', ')}</td>
                <td><button type="button" className={`btn sm ${i.available ? '' : 'danger'}`} onClick={() => run(() => R.setAvailability({ actor }, i.id, !i.available))} aria-label={`${i.name} ${i.available ? 'available, mark sold out' : 'sold out, mark available'}`}>{i.available ? 'Available' : 'Sold out'}</button></td>
                <td><button type="button" className="iconbtn ghost" aria-pressed={i.favorite} onClick={() => run(() => R.updateItem({ actor }, i.id, { favorite: !i.favorite }))} aria-label={`${i.name} favourite`} style={{ color: i.favorite ? 'var(--cobalt)' : 'var(--muted)' }}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.5 2.3 4.8 5.2.6-3.9 3.6 1 5.2L12 16.1l-4.6 2.6 1-5.2-3.9-3.6 5.2-.6z" fill={i.favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg></button></td>
                <td><button type="button" className="btn sm" onClick={() => setEdit(i)} aria-label={`Edit ${i.name}`}><Icon name="edit" size={16} />Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <EditItem item={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditItem({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const actor = useActor();
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState((item.price / 100).toFixed(item.price % 100 ? 2 : 0));
  const [aliases, setAliases] = useState(item.aliases.join(', '));
  const [err, setErr] = useState('');
  const save = async () => {
    const p = parseRupees(price);
    if (p === null) { setErr('Enter a price in rupees, like 160 or 160.50.'); return; }
    try {
      await R.updateItem({ actor }, item.id, { name: name.trim(), price: p, aliases: aliases.split(',').map((a) => a.trim()).filter(Boolean) });
      toast(`${name} saved. Bills already paid keep their old price.`); onClose();
    } catch (e) { setErr(errorText(e)); }
  };
  return (
    <DialogLite title={`Edit ${item.name}`} onClose={onClose} onSave={save}>
      <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Price (₹){item.variants.length > 1 ? `: first size (${item.variants[0]?.name})` : ''}</span><input className="input num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
      <label className="field"><span>Aliases (comma separated, e.g. cc, cold cof)</span><input className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} /></label>
      {err && <p className="err" role="alert">{err}</p>}
    </DialogLite>
  );
}

function DialogLite({ title, onClose, onSave, children }: { title: string; onClose: () => void; onSave: () => void; children: React.ReactNode }) {
  return (
    <Dialog title={title} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" onClick={onSave}>Save changes</button></>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave(); }}>{children}<button type="submit" hidden /></form>
    </Dialog>
  );
}

function Import({ onDone }: { onDone: () => void }) {
  const actor = useActor();
  const existing = useLiveQuery(() => getDb().menu.toArray(), []) ?? [];
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [mapping, setMapping] = useState<Partial<Record<MenuField, number>>>({});
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (text ? parseCsv(text) : []), [text]);
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  const preview = useMemo(() => (text ? previewMenuImport(body, mapping, existing, mode) : null), [text, body, mapping, existing, mode]);
  const load = (t: string, name: string) => { const r = parseCsv(t); setText(t); setFileName(name); setMapping(guessMapping(r[0] ?? [])); };
  const ok = preview && preview.missingRequired.length === 0 && preview.errors.length === 0 && preview.items.length > 0;
  const commit = async () => {
    if (!preview || !ok) return;
    setBusy(true);
    try { await R.commitMenuImport({ actor }, preview.items, mode); toast(`Imported ${preview.items.length} items.`); setText(null); onDone(); }
    catch (e) { toast(errorText(e), 'bad'); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <div className="card stack">
        <p>Upload a CSV with at least <b>name</b>, <b>category</b> and <b>price</b> (in rupees). Optional: station (food or drinks), variants (<code>Regular:160|Large:200</code>), modifiers (<code>Less ice:0|Extra shot:40</code>), aliases (<code>cc|cold cof</code>), available and favourite (yes or no). Nothing is saved until every row is valid, and then everything is saved at once.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="btn primary">Choose CSV file
            <input type="file" accept=".csv,text/csv" className="sr" data-testid="csv-file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text(), f.name); e.target.value = ''; }} />
          </label>
          <button className="btn" onClick={() => download('counter-demo-sample-menu.csv', sampleCsv)} data-testid="download-sample">Download sample CSV (33 items)</button>
          <button className="btn" onClick={() => load(sampleCsv, 'sample-menu.csv')}>Load the sample into the preview</button>
          {fileName && <span className="hint">Previewing {fileName}: {body.length} rows</span>}
        </div>
      </div>
      {preview && (
        <div className="card stack" data-testid="import-preview">
          <h2 className="sec-title">Column mapping</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
            {MENU_FIELDS.map((f) => (
              <label className="field" key={f}><span>{f}{REQUIRED_FIELDS.includes(f) ? ' *' : ''}</span>
                <select className="input" value={mapping[f] ?? ''} onChange={(e) => setMapping((m) => { const next = { ...m }; if (e.target.value === '') delete next[f]; else next[f] = Number(e.target.value); return next; })}>
                  <option value="">Not in file</option>
                  {header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Import mode">
            <button type="button" aria-pressed={mode === 'replace'} onClick={() => setMode('replace')}>Replace the whole menu</button>
            <button type="button" aria-pressed={mode === 'merge'} onClick={() => setMode('merge')}>Add and update items</button>
          </div>
          {preview.missingRequired.length > 0 && <div className="banner bad" role="alert" data-testid="import-missing">Map these required columns first: {preview.missingRequired.join(', ')}.</div>}
          {preview.errors.length > 0 && (
            <div className="banner bad" role="alert" style={{ display: 'block' }} data-testid="import-errors">
              <p>{preview.errors.length} {preview.errors.length === 1 ? 'problem' : 'problems'} to fix. Nothing will be imported until they're fixed.</p>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontWeight: 500 }}>{preview.errors.slice(0, 12).map((e, i) => <li key={i}>Row {e.row} · {e.field}: {e.message}</li>)}</ul>
            </div>
          )}
          {preview.warnings.length > 0 && <div className="banner warn">{preview.warnings.length} existing items will be updated.</div>}
          {ok && <div className="banner ok" data-testid="import-ok">{preview.items.length} items ready. {mode === 'replace' ? 'The current menu will be replaced.' : 'Matching items are updated, new ones added.'}</div>}
          <div style={{ maxHeight: 300, overflow: 'auto' }}>
            <table className="tbl"><thead><tr><th>Name</th><th>Category</th><th>Station</th><th className="n">Price</th><th>Sizes / options</th></tr></thead>
              <tbody>{preview.items.slice(0, 50).map((it, i) => <tr key={i}><td>{it.name}</td><td>{it.category}</td><td>{it.station}</td><td className="n num">{formatPrice(it.price)}</td><td className="hint">{[...it.variants.map((v) => v.name), ...it.modifiers.map((m) => m.name)].join(', ')}</td></tr>)}</tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => setText(null)}>Cancel</button>
            <button className="btn primary" disabled={!ok || busy} onClick={commit} data-testid="import-commit">{busy ? 'Importing…' : `Import ${preview.items.length} items`}</button>
          </div>
        </div>
      )}
    </div>
  );
}
