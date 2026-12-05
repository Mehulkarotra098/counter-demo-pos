import { useSyncExternalStore } from 'react';
import { clientPeople } from '../client/outlet';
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
  /** Live link to the server: first load, up to date, retrying after a failed poll, or paused while idle. */
  connection: 'connecting' | 'live' | 'retrying' | 'paused';
  /** Last time this device's copy was confirmed current with the server. */
  lastSyncAt: number | null;
  online: boolean;
  /** Set when a save failed because the server couldn't be reached. Payment is paused until a save succeeds. */
  storageError: string | null;
}
export const statusStore = createStore<AppStatus>({
  connection: 'connecting', lastSyncAt: null, online: typeof navigator === 'undefined' ? true : navigator.onLine, storageError: null,
});
export const useStatus = () => useSyncExternalStore(statusStore.subscribe, statusStore.get);

/** The two people on duty at this restaurant (cashier and manager). */
export const people = () => clientPeople();
export { DEMO_MANAGER_PIN } from '../domain/demo';

const readRole = (): Role => { try { return localStorage.getItem('counter.role') === 'manager' ? 'manager' : 'cashier'; } catch { return 'cashier'; } };
export const sessionStore = createStore<{ role: Role }>({ role: readRole() });
export function setRole(role: Role) {
  sessionStore.set({ role });
  try { localStorage.setItem('counter.role', role); } catch { /* storage blocked: role resets on reload */ }
}
export const useActor = (): Actor => clientPeople()[useSyncExternalStore(sessionStore.subscribe, sessionStore.get).role];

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

/**
 * Failures of saving itself, as opposed to a business rule saying no: the server couldn't be reached
 * (`NetworkError`), or it answered that it couldn't write to the database (`SaveFailedError`).
 */
const SAVE_ERRORS = new Set(['NetworkError', 'SaveFailedError']);
export function isStorageError(e: unknown) {
  const err = e as { name?: string } | null;
  return !!err && SAVE_ERRORS.has(err.name ?? '');
}

/**
 * Message for a failed action. A failed save also switches the app into "Needs attention": the header stops
 * saying "Saved to the server" and payment is blocked until a save (or Check connection) succeeds again.
 */
export function errorText(e: unknown) {
  if (isStorageError(e)) {
    const offline = (e as { name?: string }).name === 'NetworkError';
    const msg = offline
      ? "Couldn't reach the server, so the last change was NOT saved. The order on screen is kept. Check the internet connection, then choose Check connection."
      : 'The server could not save the last change, so it was NOT saved. The order on screen is kept. Choose Check connection to try again.';
    statusStore.set({ storageError: msg });
    return msg;
  }
  if (e instanceof Error) return e.message;
  return 'Something went wrong. Nothing was saved.';
}
