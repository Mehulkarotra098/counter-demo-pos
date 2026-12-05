import { useSyncExternalStore } from 'react';
import type { Actor, Role } from '../domain/types';

/** Tiny external store for app-wide UI state that isn't part of the ledger. */
type Listener = () => void;
function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set: (patch: Partial<T>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); },
    subscribe: (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export interface AppStatus {
  swState: 'unsupported' | 'installing' | 'ready' | 'failed';
  needRefresh: boolean;
  online: boolean;
  persisted: boolean | null;
  storageError: string | null;
  updateSW: ((reload?: boolean) => Promise<void>) | null;
}
export const statusStore = createStore<AppStatus>({
  swState: 'installing', needRefresh: false, online: typeof navigator === 'undefined' ? true : navigator.onLine, persisted: null, storageError: null, updateSW: null,
});
export const useStatus = () => useSyncExternalStore(statusStore.subscribe, statusStore.get);

export const PEOPLE: Record<Role, Actor> = {
  cashier: { role: 'cashier', name: 'Asha (demo cashier)' },
  manager: { role: 'manager', name: 'Rohan (demo manager)' },
};
export { DEMO_MANAGER_PIN } from '../domain/demo';

const readRole = (): Role => { try { return localStorage.getItem('counter.role') === 'manager' ? 'manager' : 'cashier'; } catch { return 'cashier'; } };
export const sessionStore = createStore<{ role: Role }>({ role: readRole() });
export function setRole(role: Role) {
  sessionStore.set({ role });
  try { localStorage.setItem('counter.role', role); } catch { /* storage blocked: role resets on reload */ }
}
export const useActor = (): Actor => PEOPLE[useSyncExternalStore(sessionStore.subscribe, sessionStore.get).role];

export interface Toast { id: number; text: string; tone?: 'bad' | 'warn' }
export const toastStore = createStore<{ toasts: Toast[] }>({ toasts: [] });
let tid = 0;
export function toast(text: string, tone?: Toast['tone']) {
  const id = ++tid;
  toastStore.set({ toasts: [...toastStore.get().toasts, { id, text, ...(tone ? { tone } : {}) }] });
  setTimeout(() => toastStore.set({ toasts: toastStore.get().toasts.filter((t) => t.id !== id) }), tone === 'bad' ? 6000 : 3200);
}
export const useToasts = () => useSyncExternalStore(toastStore.subscribe, toastStore.get).toasts;

/** Screen-reader-only announcements. A counter suffix makes repeated identical messages announce again. */
const announceStore = createStore<{ text: string; n: number }>({ text: '', n: 0 });
export function announce(text: string) {
  const n = announceStore.get().n + 1;
  announceStore.set({ text: `${text}${n % 2 ? '' : ' '}`, n });
}
export const useAnnouncement = () => useSyncExternalStore(announceStore.subscribe, announceStore.get).text;

/** Test hooks are off unless a test turns them on. They let the browser suite pause right after a commit. */
export const testHooks = {
  enabled: () => { try { return localStorage.getItem('counter.testHooks') === '1'; } catch { return false; } },
  pauseAfterCommit: () => { try { return localStorage.getItem('counter.pauseAfterCommit') === '1'; } catch { return false; } },
};

const STORAGE_ERRORS = new Set(['QuotaExceededError', 'UnknownError', 'AbortError', 'DatabaseClosedError', 'InvalidStateError', 'OpenFailedError', 'DataError']);
/** True when the browser's storage itself failed (full, closed, broken), as opposed to a business rule saying no. */
export function isStorageError(e: unknown) {
  const err = e as { name?: string; inner?: { name?: string } } | null;
  return !!err && (STORAGE_ERRORS.has(err.name ?? '') || STORAGE_ERRORS.has(err.inner?.name ?? ''));
}

/**
 * Message for a failed action. Storage failures also switch the app into "Needs attention": the header stops
 * saying "Saved on this device" and payment is blocked until a save succeeds again.
 */
export function errorText(e: unknown) {
  if (isStorageError(e)) {
    const full = (e as { name?: string; inner?: { name?: string } }).name === 'QuotaExceededError' || (e as { inner?: { name?: string } }).inner?.name === 'QuotaExceededError';
    const msg = full
      ? 'This device is out of storage, so the last change was NOT saved. The order on screen is kept. Free up space or export a backup, then choose Check storage.'
      : 'This device could not save the last change. The order on screen is kept. Choose Check storage to try again.';
    statusStore.set({ storageError: msg });
    return msg;
  }
  if (e instanceof Error) return e.message;
  return 'Something went wrong. Nothing was saved.';
}
