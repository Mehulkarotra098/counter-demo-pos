import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatINR } from '../../domain/money';
import { DEMO_MANAGER_PIN, errorText, people, useActor, useAnnouncement, useToasts } from '../store';
import { Icon } from './icons';

export { Logo } from './icons';

export const Money = ({ p, className = '' }: { p: number; className?: string }) => <span className={`money ${className}`}>{formatINR(p)}</span>;

export type DialogVariant = 'modal' | 'wide' | 'drawer' | 'sheet';

/**
 * Native <dialog>: focus stays inside, Escape closes, screen readers announce it. On close, focus goes back
 * to whatever opened it (a tile, a bill line, the search box), so the cashier never loses their place.
 */
export function Dialog({ title, onClose, children, footer, variant = 'modal', description, className = '', plain = false, titleExtra }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; variant?: DialogVariant; description?: ReactNode;
  className?: string; plain?: boolean; titleExtra?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (d && !d.open) {
      d.showModal();
      // React's autoFocus runs before showModal(), while the dialog is still hidden, so focus the intended field here.
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    return () => {
      if (d?.open) d.close();
      // Give the next screen a frame to render, then put focus back where it was if that element still exists.
      requestAnimationFrame(() => { if (opener?.isConnected && !document.querySelector('dialog[open]')) opener.focus({ preventScroll: true }); });
    };
  }, []);
  const cls = variant === 'wide' ? 'wide' : variant === 'modal' ? '' : variant;
  return (
    <dialog ref={ref} className={`${cls} ${className}`} aria-labelledby={titleId} {...(description ? { 'aria-describedby': descId } : {})}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {plain ? children : <>
        <div className="dlg-h">
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId}>{title}</h2>
            {description && <div id={descId} className="hint" style={{ marginTop: 2 }}>{description}</div>}
          </div>
          {titleExtra}
          <button type="button" className="iconbtn ghost x" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="dlg-b">{children}</div>
        {footer && <div className="dlg-f">{footer}</div>}
      </>}
      {plain && <h2 id={titleId} className="sr">{title}</h2>}
    </dialog>
  );
}

/**
 * Manager approval for discounts, voids and refunds. A cashier needs the (demo) manager PIN; a manager
 * confirms with a reason. The approver, reason and time go on the audit trail.
 */
export function ApprovalDialog({ title, description, confirmLabel, danger, extra, canConfirm = true, onConfirm, onClose }: {
  title: string; description: string; confirmLabel: string; danger?: boolean; extra?: ReactNode; canConfirm?: boolean;
  onConfirm: (reason: string, approvedBy: string, managerPin?: string) => Promise<void>; onClose: () => void;
}) {
  const actor = useActor();
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const needPin = actor.role !== 'manager';
  const ok = canConfirm && reason.trim().length >= 3 && (!needPin || pin.length >= 4) && !busy;
  const submit = async () => {
    if (!ok) return;
    setBusy(true); setErr('');
    // The engine checks the PIN (repo.requireApproval); this dialog only collects it.
    try { await onConfirm(reason.trim(), needPin ? people().manager.name : actor.name, needPin ? pin : undefined); onClose(); }
    catch (e) { setErr(/PIN/.test(errorText(e)) ? 'That PIN was not accepted. Ask the shift manager.' : errorText(e)); setBusy(false); }
  };
  return (
    <Dialog title={title} description={description} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className={`btn ${danger ? 'danger-solid' : 'primary'}`} disabled={!ok} onClick={submit}>{busy ? 'Saving…' : confirmLabel}</button>
    </>}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="stack" style={{ gap: 14 }}>
        {extra}
        <label className="field"><span>Reason (goes on the audit trail)</span>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: regular customer, wrong item made" data-autofocus maxLength={140} />
        </label>
        {needPin ? (
          <label className="field"><span>Manager PIN <span className="hint" style={{ fontWeight: 500 }}>(demo PIN: {DEMO_MANAGER_PIN})</span></span>
            <input className="input" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
        ) : <p className="hint">Approving as {actor.name}.</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export function Toasts() {
  const toasts = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className={`toast ${t.tone ?? ''}`}>{t.text}</div>)}
    </div>
  );
}

/** Polite announcements for screen readers (item added, quantity changed) without visual noise. */
export function Announcer() {
  const text = useAnnouncement();
  return <div className="sr" aria-live="polite" aria-atomic="true" data-testid="announcer">{text}</div>;
}

/** Renders children into the print-only root, so window.print() prints just the receipt. */
export function PrintRoot({ children }: { children: ReactNode }) {
  const el = document.getElementById('print-root');
  return el ? createPortal(children, el) : null;
}

/** True when a CSS media query matches; follows changes (rotation, window resize, zoom). */
export function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}
