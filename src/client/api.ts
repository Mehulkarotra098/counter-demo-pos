import type * as Engine from '../db/repo';
import type { Role } from '../domain/types';
import type { SyncPayload } from '../server/sync';
import { statusStore } from '../ui/store';
import { applySync, noteActivity, syncNow, syncPosition } from './mirror';
import { apiBase } from './outlet';

/**
 * What the screens import as `R`. Same function names and signatures as the engine (src/db/repo.ts):
 * - read helpers run in the browser, on the live mirror;
 * - every write is sent to the server (POST /api/rpc/<name>), which runs the engine on Neon in one transaction and
 *   answers with the result and the changes this device hasn't seen. The mirror is updated before the promise
 *   resolves, so the screen shows the saved state straight away.
 */
export {
  DEFAULT_SETTINGS, getActiveOrderId, getOpenShift, getRegister, getSettings, isQuotaError, openIssuesFor, pendingTenderFor,
  readBackup, shiftSummary,
} from '../db/repo';
export type {
  Backup, CheckoutResult, Ctx, ProviderSimEvent, Register, Settings, StatusCheck,
} from '../db/repo';

/** The server could not be reached at all: nothing was saved. */
export class NetworkError extends Error {
  override name = 'NetworkError';
}
/** The server was reached but could not write to the database: nothing was saved. */
export class SaveFailedError extends Error {
  override name = 'SaveFailedError';
}

interface Reply { ok: boolean; result?: unknown; sync?: SyncPayload; kind?: string; message?: string }

export async function rpc<T>(op: string, args: unknown[], role?: Role): Promise<T> {
  const { rev, epoch } = syncPosition();
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/rpc/${op}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args, role: role ?? 'cashier', since: rev, epoch }),
      cache: 'no-store',
    });
  } catch {
    statusStore.set({ online: false, connection: 'retrying' });
    throw new NetworkError("Couldn't reach the server.");
  }
  const body = (await res.json().catch(() => null)) as Reply | null;
  if (!body) throw res.status >= 500 || res.status === 0 ? new SaveFailedError('The server did not answer properly.') : new NetworkError('No answer from the server.');
  if (!body.ok) {
    if (body.kind === 'server' || res.status >= 500) throw new SaveFailedError(body.message ?? 'The server could not save this.');
    // A business rule said no (sold out, PIN not accepted, amounts don't match…): show its words as they are.
    throw new Error(body.message ?? 'That was not allowed. Nothing was saved.');
  }
  applySync(body.sync);
  noteActivity();
  statusStore.set({ storageError: null, connection: 'live', online: true, lastSyncAt: Date.now() });
  return body.result as T;
}

type AsyncFn = (...a: never[]) => Promise<unknown>;
/** A server-backed function with the engine function's exact type. `withCtx`: first argument is the acting person. */
function remote<F extends AsyncFn>(op: string, withCtx: boolean): F {
  return (async (...a: unknown[]) => {
    if (withCtx) {
      const [ctx, ...rest] = a as [Engine.Ctx, ...unknown[]];
      return rpc(op, rest, ctx.actor.role);
    }
    return rpc(op, a);
  }) as unknown as F;
}

export const saveSettings = remote<typeof Engine.saveSettings>('saveSettings', false);
export const openShift = remote<typeof Engine.openShift>('openShift', true);
export const newOrder = remote<typeof Engine.newOrder>('newOrder', true);
export const ensureActiveOrder = remote<typeof Engine.ensureActiveOrder>('ensureActiveOrder', true);
export const addItem = remote<typeof Engine.addItem>('addItem', true);
export const editLine = remote<typeof Engine.editLine>('editLine', true);
export const changeQty = remote<typeof Engine.changeQty>('changeQty', true);
export const changeNote = remote<typeof Engine.changeNote>('changeNote', true);
export const setOrderType = remote<typeof Engine.setOrderType>('setOrderType', true);
export const holdOrder = remote<typeof Engine.holdOrder>('holdOrder', true);
export const resumeOrder = remote<typeof Engine.resumeOrder>('resumeOrder', true);
export const applyDiscount = remote<typeof Engine.applyDiscount>('applyDiscount', true);
export const removeDiscount = remote<typeof Engine.removeDiscount>('removeDiscount', true);
export const sendToKitchen = remote<typeof Engine.sendToKitchen>('sendToKitchen', true);
export const setTicketStatus = remote<typeof Engine.setTicketStatus>('setTicketStatus', true);
export const checkoutCash = remote<typeof Engine.checkoutCash>('checkoutCash', true);
export const startUpi = remote<typeof Engine.startUpi>('startUpi', true);
export const simulateMerchantPayment = remote<typeof Engine.simulateMerchantPayment>('simulateMerchantPayment', true);
export const confirmUpi = remote<typeof Engine.confirmUpi>('confirmUpi', true);
export const closeUpiAttempt = remote<typeof Engine.closeUpiAttempt>('closeUpiAttempt', true);
export const simulateProviderEvent = remote<typeof Engine.simulateProviderEvent>('simulateProviderEvent', true);
export const checkPaymentStatus = remote<typeof Engine.checkPaymentStatus>('checkPaymentStatus', true);
export const voidOrder = remote<typeof Engine.voidOrder>('voidOrder', true);
export const refundSale = remote<typeof Engine.refundSale>('refundSale', true);
export const recordPrint = remote<typeof Engine.recordPrint>('recordPrint', true);
export const resolveIssue = remote<typeof Engine.resolveIssue>('resolveIssue', true);
export const closeShift = remote<typeof Engine.closeShift>('closeShift', true);
export const setAvailability = remote<typeof Engine.setAvailability>('setAvailability', true);
export const updateItem = remote<typeof Engine.updateItem>('updateItem', true);
export const commitMenuImport = remote<typeof Engine.commitMenuImport>('commitMenuImport', true);
export const exportAll = remote<typeof Engine.exportAll>('exportAll', false);
export const restoreAll = remote<typeof Engine.restoreAll>('restoreAll', false);
export const resetDemo = remote<typeof Engine.resetDemo>('resetDemo', false);

/** "Check connection": asks the server whether it can reach the database, then refreshes this device's copy. */
export async function checkStorage() {
  let res: Response;
  try {
    res = await fetch('/api/health', { cache: 'no-store' });
  } catch {
    throw new NetworkError("Couldn't reach the server.");
  }
  if (!res.ok) throw new SaveFailedError('The server is up but cannot reach the database.');
  await syncNow();
  statusStore.set({ storageError: null });
}
