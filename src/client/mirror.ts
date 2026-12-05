import { setDb } from '../db/db';
import { createMemoryDb } from '../db/memory';
import type { SyncPayload } from '../server/sync';
import { statusStore } from '../ui/store';
import { apiBase } from './outlet';

/**
 * The browser's live copy of the outlet's data. Screens read from it (through getDb(), useLiveQuery and the
 * engine's read helpers) exactly as they read IndexedDB before. It is filled and kept current from the server:
 *
 * - a full snapshot on first load, and again after a reset or restore anywhere (the server's `epoch` changes);
 * - after every action this device takes, the server's reply carries all changes since this device's `rev`;
 * - every 2 seconds while the screen is visible, it asks for changes made by other devices (the kitchen sees a new
 *   ticket, the register sees "Ready"). After 30 minutes with no taps and no new data it pauses until touched, so an
 *   unattended screen doesn't keep the database awake.
 *
 * Nothing is written here except what the server confirmed.
 */
export const mirror = createMemoryDb();
let rev = 0;
let epoch: string | null = null;

export const syncPosition = () => ({ rev, epoch });

export function installMirror() {
  setDb(mirror);
}

/** Applies a payload unless it is older than what this device already has. */
export function applySync(s: SyncPayload | undefined | null) {
  if (!s) return;
  if (s.full) {
    if (s.epoch === epoch && s.rev <= rev) return;
    mirror.replaceAll(s.rows);
  } else {
    if (s.epoch !== epoch || s.rev <= rev) return;
    mirror.applyRows(s.rows, s.deletes);
  }
  if (s.full || s.rev > rev) {
    const changed = s.full || Object.keys(s.rows).length > 0 || Object.keys(s.deletes).length > 0;
    if (changed) lastActivity = Date.now();
  }
  rev = s.rev;
  epoch = s.epoch;
}

// ---------- polling ----------
const ACTIVE_MS = 2000;
const RETRY_MAX_MS = 15_000;
const IDLE_PAUSE_MS = 30 * 60_000;
let lastActivity = Date.now();
let inflight: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
let started = false;

async function pull(): Promise<void> {
  const res = await fetch(`${apiBase()}/sync?since=${rev}&epoch=${encodeURIComponent(epoch ?? '')}`, { cache: 'no-store' });
  const body = (await res.json().catch(() => null)) as { ok: boolean; sync?: SyncPayload; message?: string } | null;
  if (!res.ok || !body?.ok) throw new Error(body?.message ?? `Sync failed (${res.status})`);
  applySync(body.sync);
}

/** Fetches changes now. Concurrent calls share one request (and one follow-up if asked while it ran). */
export function syncNow(): Promise<void> {
  if (inflight) { again = true; return inflight; }
  inflight = (async () => {
    try {
      do {
        again = false;
        await pull();
      } while (again);
      failures = 0;
      statusStore.set({ connection: 'live', online: true, lastSyncAt: Date.now() });
    } catch (e) {
      failures++;
      statusStore.set({ connection: 'retrying', online: false });
      throw e;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (typeof document !== 'undefined' && document.hidden) return; // resumes on visibilitychange
  if (Date.now() - lastActivity > IDLE_PAUSE_MS) { statusStore.set({ connection: 'paused' }); return; }
  const wait = failures ? Math.min(RETRY_MAX_MS, ACTIVE_MS * 2 ** Math.min(failures, 3)) : ACTIVE_MS;
  timer = setTimeout(() => { syncNow().catch(() => {}).finally(schedule); }, wait);
}

function wake() {
  const wasPaused = statusStore.get().connection === 'paused';
  lastActivity = Date.now();
  if (wasPaused || !timer) { syncNow().catch(() => {}).finally(schedule); }
}

/** First load: install the mirror, fetch everything, then keep it current. Rejects if the server can't be reached. */
export async function startSync(): Promise<void> {
  installMirror();
  if (!started) {
    started = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else if (timer) { clearTimeout(timer); timer = null; } });
    window.addEventListener('online', wake);
    window.addEventListener('offline', () => statusStore.set({ online: false }));
    for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => { const paused = statusStore.get().connection === 'paused'; lastActivity = Date.now(); if (paused) wake(); }, { passive: true, capture: true });
  }
  await syncNow();
  schedule();
}

/** After this device saved something: note the activity so polling stays quick. */
export function noteActivity() {
  lastActivity = Date.now();
  if (statusStore.get().connection === 'paused') wake();
}
