import type { Paise } from './money';

export type Station = 'food' | 'drinks';
export type OrderType = 'takeaway' | 'dine-in';
export type Role = 'cashier' | 'manager';

export interface Actor {
  role: Role;
  name: string;
}

export interface Variant {
  id: string;
  name: string;
  /** Full price of the item in this variant (not a surcharge). */
  price: Paise;
}

export interface Modifier {
  id: string;
  name: string;
  /** Extra charge per unit; 0 for no-charge instructions like "Less ice". */
  price: Paise;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  station: Station;
  /** Price when the item has no variants, or the default variant's price. */
  price: Paise;
  variants: Variant[];
  modifiers: Modifier[];
  aliases: string[];
  favorite: boolean;
  available: boolean;
  sort: number;
}

export interface TaxProfile {
  id: string;
  label: string;
  mode: 'exclusive' | 'inclusive';
  /** Basis points: 500 = 5%. */
  rateBp: number;
  synthetic: boolean;
  effectiveFrom: string;
}

export interface Discount {
  kind: 'percent' | 'fixed';
  /** Basis points for percent (1000 = 10%), paise for fixed. */
  value: number;
  reason: string;
  approvedBy: string;
  approvedAt: string;
}

export interface OrderLine {
  id: string;
  itemId: string;
  name: string;
  variantId?: string;
  variantName?: string;
  /** Base or variant price per unit, snapshotted when the line was added. */
  unitPrice: Paise;
  modifiers: Modifier[];
  note: string;
  qty: number;
  station: Station;
  /** Units already sent to the kitchen. qty < sentQty means a cancellation is waiting to be sent. */
  sentQty: number;
  addedAt: string;
}

export type OrderStatus = 'draft' | 'sent' | 'awaiting_payment' | 'completed' | 'voided';

export interface Order {
  id: string;
  registerId: string;
  shiftId: string;
  status: OrderStatus;
  type: OrderType;
  tableLabel: string;
  /** Pickup token shown to the kitchen and customer; separate from the receipt series. */
  token?: number;
  businessDate?: string;
  lines: OrderLine[];
  discount?: Discount;
  held: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  void?: { reason: string; approvedBy: string; at: string };
  saleId?: string;
}

export type TicketKind = 'new' | 'addition' | 'cancellation' | 'void';
export type TicketStatus = 'new' | 'preparing' | 'ready';

export interface KitchenTicketLine {
  lineId: string;
  name: string;
  variantName?: string;
  modifiers: string[];
  note: string;
  qty: number;
}

export interface KitchenTicket {
  id: string;
  /** Short human ID shown on the ticket, e.g. K-0042. Stable for the ticket's life. */
  code: string;
  orderId: string;
  station: Station;
  kind: TicketKind;
  /** The first ticket for this order and station; amendments point back to it. */
  linkedTo?: string;
  linkedCode?: string;
  token?: number;
  orderType: OrderType;
  tableLabel: string;
  lines: KitchenTicketLine[];
  status: TicketStatus;
  createdAt: string;
  statusAt: string;
  opId: string;
}

export interface SaleLine {
  lineId: string;
  itemId: string;
  name: string;
  variantName?: string;
  modifiers: Modifier[];
  note: string;
  qty: number;
  unitPrice: Paise;
  gross: Paise;
  discount: Paise;
  taxable: Paise;
  tax: Paise;
  total: Paise;
}

export interface SaleTotals {
  subtotal: Paise;
  discount: Paise;
  taxable: Paise;
  tax: Paise;
  total: Paise;
}

/** Immutable once written. Corrections are separate linked refunds. */
export interface Sale {
  id: string;
  orderId: string;
  receiptNo: string;
  registerId: string;
  outletId: string;
  shiftId: string;
  businessDate: string;
  token?: number;
  orderType: OrderType;
  tableLabel: string;
  lines: SaleLine[];
  totals: SaleTotals;
  tax: TaxProfile;
  discount?: Discount;
  tenderIds: string[];
  cashier: string;
  createdAt: string;
  demo: true;
  opId: string;
}

export type TenderMethod = 'cash' | 'upi_sim';
/** pending → confirmed | cancelled (staff) | superseded (switched to cash) | failed | expired (provider status). */
export type TenderStatus = 'pending' | 'confirmed' | 'cancelled' | 'superseded' | 'failed' | 'expired';
/** Who established that the money arrived: the (simulated) provider's status check, or staff checking the merchant app. */
export type TenderVerification = 'provider_status' | 'staff_merchant_app';
/** What the last status check said, kept so the screen can show it with its time. */
export type StatusCheckResult = 'pending' | 'confirmed' | 'failed' | 'expired' | 'no_answer' | 'unreachable' | 'amount_mismatch';

export interface Tender {
  id: string;
  orderId: string;
  shiftId: string;
  method: TenderMethod;
  /** Amount applied to the bill. */
  amount: Paise;
  /** Cash handed over by the customer (cash only). */
  tendered?: Paise;
  change?: Paise;
  status: TenderStatus;
  saleId?: string;
  /** Simulated merchant-record reference this tender was checked against (UPI only). */
  merchantRef?: string;
  /** Order-linked reference shown on the (simulated) dynamic QR, e.g. SIMQR-000007. UPI only. */
  providerRef?: string;
  verifiedBy?: TenderVerification;
  lastCheckAt?: string;
  lastCheckResult?: StatusCheckResult;
  /** Number of status checks made for this attempt. */
  checks?: number;
  createdAt: string;
  createdBy: string;
  confirmedAt?: string;
  confirmedBy?: string;
  closedReason?: string;
  opId: string;
}

/** A simulated entry in the outlet's UPI merchant app. Stands in for the provider's record. */
export interface MerchantRecord {
  id: string;
  ref: string;
  amount: Paise;
  receivedAt: string;
  /** Pending attempt the customer was paying for, when known. */
  forTenderId?: string;
  matchedTenderId?: string;
  /** Provider-side outcome. Missing means success (records written before this field existed). */
  kind?: 'success' | 'failure' | 'expired';
}

export interface Refund {
  id: string;
  saleId: string;
  receiptNo: string;
  /** The shift the cash left the drawer in. Must be open when the refund is recorded. */
  shiftId: string;
  method: 'cash';
  amount: Paise;
  reason: string;
  approvedBy: string;
  createdAt: string;
  createdBy: string;
  opId: string;
}

export interface Shift {
  id: string;
  registerId: string;
  outletId: string;
  status: 'open' | 'closed';
  openingFloat: Paise;
  openedAt: string;
  openedBy: string;
  businessDate: string;
  closedAt?: string;
  closedBy?: string;
  close?: ShiftCloseSnapshot;
}

export interface ShiftSummary {
  openingFloat: Paise;
  salesCount: number;
  grossSales: Paise;
  discounts: Paise;
  tax: Paise;
  salesTotal: Paise;
  cashSales: Paise;
  upiConfirmed: Paise;
  refundsCount: number;
  cashRefunds: Paise;
  netSales: Paise;
  expectedCash: Paise;
  voidsCount: number;
  pendingUpiCount: number;
  pendingUpiValue: Paise;
}

export interface ShiftCloseSnapshot extends ShiftSummary {
  countedCash: Paise;
  variance: Paise;
  explanation: string;
  openIssues: number;
  closedAt: string;
  closedBy: string;
  opId: string;
}

export type IssueKind = 'upi_superseded' | 'possible_duplicate_collection' | 'unmatched_merchant_record' | 'amount_mismatch' | 'late_payment';

export interface Issue {
  id: string;
  kind: IssueKind;
  message: string;
  orderId?: string;
  saleId?: string;
  tenderId?: string;
  merchantRecordId?: string;
  shiftId?: string;
  amount?: Paise;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolution?: string;
}

export interface PrintRequest {
  id: string;
  kind: 'receipt';
  saleId: string;
  receiptNo: string;
  width: 58 | 80;
  copy: number;
  duplicate: boolean;
  requestedAt: string;
  requestedBy: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  role: Role;
  action: string;
  entity: 'order' | 'sale' | 'tender' | 'refund' | 'shift' | 'menu' | 'ticket' | 'issue' | 'print' | 'system';
  entityId: string;
  reason?: string;
  detail?: string;
}

/** Remembers each committed operation so a retry, double-click or second tab returns the same result. */
export interface OpRecord {
  opId: string;
  kind: string;
  payloadHash: string;
  resultId: string;
  at: string;
}

export interface Meta {
  key: string;
  value: unknown;
}
