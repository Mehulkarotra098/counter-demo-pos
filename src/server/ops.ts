import { z } from 'zod';
import * as R from '../db/repo';
import type { Mode } from '../db/store';

/**
 * Every action a screen can take, as the server exposes it at POST /api/rpc/<name>. Each entry says whether the
 * engine function takes the acting person (`ctx`) as its first argument, validates the remaining arguments, and
 * names the engine function. The route runs it inside one Postgres transaction.
 *
 * The argument lists mirror the engine's signatures, so src/client/api.ts can offer the same functions to screens.
 */
const id = z.string().min(1).max(120);
const opId = id;
const paise = z.number().int().min(-1e12).max(1e12);
const text = (max: number) => z.string().max(max);
const choice = z.object({
  variantId: id.optional(),
  modifierIds: z.array(z.string().max(120)).max(30).optional(),
  note: text(200).optional(),
  qty: z.number().int().min(0).max(999).optional(),
});
const station = z.enum(['food', 'drinks']);
const priced = z.object({ id, name: text(80), price: paise });
const menuItemInput = z.object({
  name: text(80).min(1), category: text(60).min(1), station, price: paise,
  variants: z.array(priced).max(20), modifiers: z.array(priced).max(40), aliases: z.array(text(40)).max(20),
  favorite: z.boolean(), available: z.boolean(),
});
const settingsPatch = z.object({
  receiptWidth: z.union([z.literal(58), z.literal(80)]), density: z.enum(['compact', 'roomy']), images: z.boolean(),
  cutoffHour: z.number().int().min(0).max(23), guideDismissed: z.boolean(), pendingBlocksClose: z.boolean(),
}).partial().strict();

interface OpDef {
  ctx: boolean;
  mode: Mode;
  args: z.ZodType<unknown[]>;
  fn: (...a: never[]) => Promise<unknown>;
}
const op = (ctx: boolean, args: z.ZodType<unknown[]>, fn: OpDef['fn'], mode: Mode = 'rw'): OpDef => ({ ctx, mode, args, fn });

export const OPS: Record<string, OpDef> = {
  saveSettings: op(false, z.tuple([settingsPatch]), R.saveSettings),
  openShift: op(true, z.tuple([z.object({ openingFloat: paise, opId })]), R.openShift),
  newOrder: op(true, z.tuple([z.enum(['takeaway', 'dine-in']).optional()]), R.newOrder),
  ensureActiveOrder: op(true, z.tuple([]), R.ensureActiveOrder),
  addItem: op(true, z.tuple([id, id, choice]), R.addItem),
  editLine: op(true, z.tuple([id, id, id, choice]), R.editLine),
  changeQty: op(true, z.tuple([id, id, z.number().int().min(0).max(999)]), R.changeQty),
  changeNote: op(true, z.tuple([id, id, text(200)]), R.changeNote),
  setOrderType: op(true, z.tuple([id, z.enum(['takeaway', 'dine-in']), text(40).optional()]), R.setOrderType),
  holdOrder: op(true, z.tuple([id]), R.holdOrder),
  resumeOrder: op(true, z.tuple([id]), R.resumeOrder),
  applyDiscount: op(true, z.tuple([id, z.object({ kind: z.enum(['percent', 'fixed']), value: paise, reason: text(200), approvedBy: text(80) }), text(20).optional()]), R.applyDiscount),
  removeDiscount: op(true, z.tuple([id]), R.removeDiscount),
  sendToKitchen: op(true, z.tuple([id, opId]), R.sendToKitchen),
  setTicketStatus: op(true, z.tuple([id, z.enum(['new', 'preparing', 'ready'])]), R.setTicketStatus),
  checkoutCash: op(true, z.tuple([z.object({ orderId: id, tendered: paise, opId })]), R.checkoutCash),
  startUpi: op(true, z.tuple([z.object({ orderId: id, opId })]), R.startUpi),
  simulateMerchantPayment: op(true, z.tuple([z.object({ tenderId: id.optional(), amount: paise, ref: text(40).optional() })]), R.simulateMerchantPayment),
  confirmUpi: op(true, z.tuple([z.object({ tenderId: id, merchantRecordId: id, opId })]), R.confirmUpi),
  closeUpiAttempt: op(true, z.tuple([z.object({ tenderId: id, reason: text(200), switchingToCash: z.boolean() })]), R.closeUpiAttempt),
  simulateProviderEvent: op(true, z.tuple([z.object({ tenderId: id, event: z.enum(['failure', 'expired', 'no_answer', 'duplicate_success']) })]), R.simulateProviderEvent),
  checkPaymentStatus: op(true, z.tuple([z.object({ tenderId: id, online: z.boolean(), opId })]), R.checkPaymentStatus),
  voidOrder: op(true, z.tuple([z.object({ orderId: id, reason: text(200), approvedBy: text(80), opId, managerPin: text(20).optional() })]), R.voidOrder),
  refundSale: op(true, z.tuple([z.object({ saleId: id, reason: text(200), approvedBy: text(80), opId, managerPin: text(20).optional() })]), R.refundSale),
  recordPrint: op(true, z.tuple([id, z.union([z.literal(58), z.literal(80)])]), R.recordPrint),
  resolveIssue: op(true, z.tuple([id, text(300)]), R.resolveIssue),
  closeShift: op(true, z.tuple([z.object({ shiftId: id, countedCash: paise, explanation: text(300), opId })]), R.closeShift),
  setAvailability: op(true, z.tuple([id, z.boolean()]), R.setAvailability),
  updateItem: op(true, z.tuple([id, z.object({ name: text(80), price: paise, aliases: z.array(text(40)).max(20), favorite: z.boolean(), available: z.boolean(), station }).partial().strict()]), R.updateItem),
  commitMenuImport: op(true, z.tuple([z.array(menuItemInput).max(500), z.enum(['replace', 'merge'])]), R.commitMenuImport),
  exportAll: op(false, z.tuple([]), R.exportAll, 'r'),
  restoreAll: op(false, z.tuple([z.unknown()]), R.restoreAll),
  resetDemo: op(false, z.tuple([z.enum(['clean', 'example'])]), R.resetDemo),
};
export type OpName = keyof typeof OPS;
