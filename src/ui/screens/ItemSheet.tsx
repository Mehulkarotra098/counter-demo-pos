import { useState } from 'react';
import { formatINR, formatPrice } from '../../domain/money';
import type { MenuItem, OrderLine } from '../../domain/types';
import type { AddChoice } from '../../domain/order';
import { Dialog } from '../components/ui';

const QUICK_NOTES = ['Cut in half', 'Parcel', 'Less spicy', 'Extra hot', 'Serve first'];

/** Options for one item: size, add-ons and a kitchen note. Enter adds; Esc goes back. */
export function ItemSheet({ item, line, onAdd, onClose }: {
  item: MenuItem; line?: OrderLine | undefined; onAdd: (c: AddChoice) => Promise<void>; onClose: () => void;
}) {
  const [variantId, setVariantId] = useState<string | undefined>(line?.variantId ?? item.variants[0]?.id);
  const [mods, setMods] = useState<string[]>(line?.modifiers.map((m) => m.id) ?? []);
  const [note, setNote] = useState(line?.note ?? '');
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [busy, setBusy] = useState(false);
  const unit = (item.variants.find((v) => v.id === variantId)?.price ?? item.price) + item.modifiers.filter((m) => mods.includes(m.id)).reduce((a, m) => a + m.price, 0);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try { await onAdd({ ...(variantId ? { variantId } : {}), modifierIds: mods, note, qty }); onClose(); } finally { setBusy(false); }
  };
  return (
    <Dialog title={item.name} description={`${item.category} · ${item.station === 'drinks' ? 'Drinks station' : 'Food station'}`} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Back</button>
      <button className="btn primary big" onClick={submit} disabled={busy} data-testid="sheet-add">{line ? 'Update' : 'Add'} · {formatINR(unit * qty)}</button>
    </>}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {item.variants.length > 0 && (
          <fieldset>
            <legend>Size</legend>
            <div className="opts" role="radiogroup" aria-label="Size">
              {item.variants.map((v, i) => (
                <button type="button" key={v.id} className="opt" role="radio" aria-checked={variantId === v.id} onClick={() => setVariantId(v.id)} autoFocus={i === 0}>
                  {v.name} <small>{formatPrice(v.price)}</small>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {item.modifiers.length > 0 && (
          <fieldset>
            <legend>Add-ons and instructions</legend>
            <div className="opts">
              {item.modifiers.map((m, i) => (
                <button type="button" key={m.id} className="opt" aria-pressed={mods.includes(m.id)} autoFocus={item.variants.length === 0 && i === 0}
                  onClick={() => setMods((x) => (x.includes(m.id) ? x.filter((y) => y !== m.id) : [...x, m.id]))}>
                  {m.name} <small>{m.price ? `+${formatPrice(m.price)}` : 'free'}</small>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <label className="field"><span>Note for the kitchen</span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. Cut in half" autoFocus={item.variants.length === 0 && item.modifiers.length === 0} />
        </label>
        <div className="opts" aria-label="Quick notes">
          {QUICK_NOTES.map((n) => <button type="button" key={n} className="opt" style={{ minHeight: 36, fontSize: 13 }} aria-pressed={note === n} onClick={() => setNote(note === n ? '' : n)}>{n}</button>)}
        </div>
        <fieldset>
          <legend>Quantity</legend>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="iconbtn" aria-label="One less" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
            <span className="num" style={{ fontSize: 22, fontWeight: 700, minWidth: 30, textAlign: 'center' }} aria-live="polite">{qty}</span>
            <button type="button" className="iconbtn" aria-label="One more" onClick={() => setQty((q) => Math.min(99, q + 1))}>+</button>
          </div>
        </fieldset>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
