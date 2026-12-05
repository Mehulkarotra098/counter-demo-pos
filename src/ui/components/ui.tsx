import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatINR } from '../../domain/money';
import { DEMO_MANAGER_PIN, errorText, PEOPLE, useActor, useToasts } from '../store';

export const Money = ({ p, className = '' }: { p: number; className?: string }) => <span className={`money ${className}`}>{formatINR(p)}</span>;

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#5fd0a0" />
      <path d="M9 11h14M9 16h10M9 21h7" stroke="#1f121c" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="23" cy="21" r="2.4" fill="#1f121c" />
    </svg>
  );
}

export function SearchIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>;
}

/** Native <dialog>: focus is trapped, Esc closes, and screen readers announce it as a dialog. */
export function Dialog({ title, onClose, children, footer, wide = false, description }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; description?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby={titleId} {...(description ? { 'aria-describedby': descId } : {})}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="dlg-h">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description && <p id={descId} className="hint" style={{ marginTop: 4 }}>{description}</p>}
        </div>
        <button className="iconbtn ghost x" onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="dlg-b">{children}</div>
      {footer && <div className="dlg-f">{footer}</div>}
    </dialog>
  );
}

/**
 * Manager approval for discounts, voids and refunds. A cashier needs the (demo) manager PIN; a manager
 * confirms with a reason. The approver, reason and time go on the audit trail.
 */
export function ApprovalDialog({ title, description, confirmLabel, danger, extra, canConfirm = true, onConfirm, onClose }: {
  title: string; description: string; confirmLabel: string; danger?: boolean; extra?: ReactNode; canConfirm?: boolean;
  onConfirm: (reason: string, approvedBy: string) => Promise<void>; onClose: () => void;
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
    if (needPin && pin !== DEMO_MANAGER_PIN) { setErr('That PIN is not right. Ask the shift manager.'); return; }
    setBusy(true); setErr('');
    try { await onConfirm(reason.trim(), PEOPLE.manager.name); onClose(); } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <Dialog title={title} description={description} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className={`btn ${danger ? 'danger' : 'dark'}`} disabled={!ok} onClick={submit}>{busy ? 'Saving…' : confirmLabel}</button>
    </>}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="stack" style={{ gap: 14 }}>
        {extra}
        <label className="field"><span>Reason (goes on the audit trail)</span>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Regular customer, wrong item made" autoFocus maxLength={140} />
        </label>
        {needPin ? (
          <label className="field"><span>Manager PIN <span className="hint">(demo PIN: {DEMO_MANAGER_PIN})</span></span>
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

/** Renders children into the print-only root, so window.print() prints just the receipt. */
export function PrintRoot({ children }: { children: ReactNode }) {
  const el = document.getElementById('print-root');
  return el ? createPortal(children, el) : null;
}
