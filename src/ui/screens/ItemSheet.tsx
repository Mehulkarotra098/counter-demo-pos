import { useRef, useState } from 'react';
import { formatINR, formatPrice } from '../../domain/money';
import type { AddChoice } from '../../domain/order';
import type { MenuItem, OrderLine } from '../../domain/types';
import { Icon } from '../components/icons';
import { Dialog } from '../components/ui';

const QUICK_NOTES = ['Cut in half', 'Parcel', 'Less spicy', 'Extra hot', 'Serve first'];

/**
 * Options for one item: required size first, then add-ons, a kitchen note and quantity. A right-side drawer on wide
 * screens, a bottom sheet on narrow ones. The button always shows what the line will cost. Esc goes back untouched.
 */
export function ItemDrawer({ item, line, narrow, onAdd, onClose }: {
  item: MenuItem; line?: OrderLine | undefined; narrow: boolean; onAdd: (c: AddChoice) => Promise<void>; onClose: () => void;
}) {
  const sized = item.variants.length > 1;
  const [variantId, setVariantId] = useState<string | undefined>(line?.variantId ?? item.variants[0]?.id);
  const [mods, setMods] = useState<string[]>(line?.modifiers.map((m) => m.id) ?? []);
  const [note, setNote] = useState(line?.note ?? '');
  const [qty, setQty] = useState(line?.qty ?? 1);
  const [busy, setBusy] = useState(false);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const variant = item.variants.find((v) => v.id === variantId);
  // Same pricing rule as the engine: an edited line keeps its price unless its size or add-ons change.
  const sameOptions = !!line && variantId === line.variantId && [...mods].sort().join() === line.modifiers.map((m) => m.id).sort().join();
  const todayUnit = (variant?.price ?? item.price) + item.modifiers.filter((m) => mods.includes(m.id)).reduce((a, m) => a + m.price, 0);
  const keptUnit = line ? line.unitPrice + line.modifiers.reduce((a, m) => a + m.price, 0) : todayUnit;
  const unit = sameOptions ? keptUnit : todayUnit;
  const priceMoved = !!line && (variant?.price ?? item.price) !== line.unitPrice;
  const picked = [sized ? variant?.name : null, ...item.modifiers.filter((m) => mods.includes(m.id)).map((m) => m.name), note ? `“${note}”` : null].filter(Boolean);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try { await onAdd({ ...(variantId ? { variantId } : {}), modifierIds: mods, note, qty }); onClose(); } catch { setBusy(false); }
  };
  const moveRadio = (e: React.KeyboardEvent, i: number) => {
    const n = item.variants.length;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const j = (i + step + n) % n;
    setVariantId(item.variants[j]!.id);
    radios.current[j]?.focus();
  };
  const priceLabel = sized ? `from ${formatPrice(Math.min(...item.variants.map((v) => v.price)))}` : formatPrice(item.price);
  return (
    <Dialog variant={narrow ? 'sheet' : 'drawer'} title={item.name} onClose={onClose}
      description={<span className="num">{priceLabel} · {item.station === 'drinks' ? 'Drinks station' : 'Food station'}</span>}
      footer={<div style={{ display: 'grid', gap: 8, width: '100%' }}>
        <p className="drawer-sum" aria-live="polite">{qty} × {picked.length ? picked.join(' · ') : 'no options'}</p>
        <div className="drawer-f">
          <button type="button" className="btn big" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary big" onClick={submit} disabled={busy} data-testid="sheet-add">
            <span>{busy ? 'Saving…' : line ? 'Save changes' : 'Add item'}</span><span className="num">{formatINR(unit * qty)}</span>
          </button>
        </div>
      </div>}>
      <form className="stack" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {priceMoved && (
          <p className="banner info" data-testid="price-rule">
            <Icon name="info" size={18} /><span>This line keeps {formatPrice(line!.unitPrice)}, the price when it was added. Changing the size or add-ons uses today's price.</span>
          </p>
        )}
        {item.variants.length > 0 && (
          <fieldset>
            <legend>Size {sized && <span className="req">Required</span>}</legend>
            <div className="choices" role="radiogroup" aria-label="Size" aria-required={sized}>
              {item.variants.map((v, i) => (
                <button type="button" key={v.id} ref={(el) => { radios.current[i] = el; }} className="choice" role="radio" aria-checked={variantId === v.id}
                  tabIndex={variantId === v.id ? 0 : -1} onClick={() => setVariantId(v.id)} onKeyDown={(e) => moveRadio(e, i)} data-autofocus={sized && variantId === v.id ? '' : undefined}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span className="tick">{variantId === v.id && <Icon name="check" size={14} />}</span>{v.name}</span>
                  <small>{formatPrice(v.price)}</small>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {item.modifiers.length > 0 && (
          <fieldset>
            <legend>Add-ons and instructions <span className="opt-note">Optional</span></legend>
            <div className="choices">
              {item.modifiers.map((m, i) => (
                <button type="button" key={m.id} className="choice check" aria-pressed={mods.includes(m.id)} data-autofocus={!sized && !line && i === 0 ? '' : undefined}
                  onClick={() => setMods((x) => (x.includes(m.id) ? x.filter((y) => y !== m.id) : [...x, m.id]))}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span className="tick">{mods.includes(m.id) && <Icon name="check" size={14} />}</span>{m.name}</span>
                  <small>{m.price ? `+${formatPrice(m.price)}` : 'Free'}</small>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="stack" style={{ gap: 8 }}>
          <label className="field"><span>Note for the kitchen</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="For example: Cut in half" data-autofocus={!sized && (item.modifiers.length === 0 || !!line) ? '' : undefined} />
          </label>
          <div className="notes" role="group" aria-label="Quick notes">
            {QUICK_NOTES.map((n) => <button type="button" key={n} aria-pressed={note === n} onClick={() => setNote(note === n ? '' : n)}>{n}</button>)}
          </div>
        </div>
        <fieldset>
          <legend>Quantity</legend>
          <div className="qty-row">
            <div className="stepper" role="group" aria-label={`Quantity ${qty}`}>
              <button type="button" aria-label="One less" disabled={qty <= 1} onClick={() => setQty((x) => Math.max(1, x - 1))}><Icon name="minus" size={18} /></button>
              <span className="n">{qty}</span>
              <button type="button" aria-label="One more" onClick={() => setQty((x) => Math.min(99, x + 1))}><Icon name="plus" size={18} /></button>
            </div>
            <span className="hint num">{formatINR(unit)} each</span>
          </div>
        </fieldset>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
