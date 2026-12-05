import Dexie, { type Table } from 'dexie';
import type {
  AuditEvent, Issue, KitchenTicket, MenuItem, MerchantRecord, Meta, OpRecord, Order, PrintRequest, Refund, Sale, Shift, Tender,
} from '../domain/types';

/**
 * One IndexedDB database per browser profile. Financial tables (sales, tenders, refunds) are append-only:
 * rows are written once inside a transaction and never edited afterwards (tender status changes only
 * while the tender is still pending).
 */
export class CounterDB extends Dexie {
  menu!: Table<MenuItem, string>;
  orders!: Table<Order, string>;
  tickets!: Table<KitchenTicket, string>;
  sales!: Table<Sale, string>;
  tenders!: Table<Tender, string>;
  merchant!: Table<MerchantRecord, string>;
  refunds!: Table<Refund, string>;
  shifts!: Table<Shift, string>;
  issues!: Table<Issue, string>;
  prints!: Table<PrintRequest, string>;
  audit!: Table<AuditEvent, string>;
  ops!: Table<OpRecord, string>;
  meta!: Table<Meta, string>;

  constructor(name = 'counter-demo') {
    super(name);
    this.version(1).stores({
      menu: 'id, category, sort, name',
      orders: 'id, status, shiftId, token, businessDate, updatedAt, saleId',
      tickets: 'id, &code, orderId, station, status, createdAt',
      // &orderId: at most one completed sale per order, enforced by the database itself.
      sales: 'id, &orderId, &receiptNo, shiftId, businessDate, createdAt',
      tenders: 'id, orderId, shiftId, status, method, saleId, createdAt',
      merchant: 'id, &ref, forTenderId, matchedTenderId, receivedAt',
      // &saleId: a sale can be refunded once (full refunds only in the demo).
      refunds: 'id, &saleId, shiftId, createdAt',
      shifts: 'id, status, registerId, openedAt, businessDate',
      issues: 'id, status, kind, orderId, createdAt',
      prints: 'id, saleId, requestedAt',
      audit: 'id, at, entity, entityId',
      ops: 'opId, kind',
      meta: 'key',
    });
  }
}

export const LEDGER_TABLES = ['menu', 'orders', 'tickets', 'sales', 'tenders', 'merchant', 'refunds', 'shifts', 'issues', 'prints', 'audit', 'ops', 'meta'] as const;
export type LedgerTable = (typeof LEDGER_TABLES)[number];

let instance: CounterDB | null = null;
export function getDb(): CounterDB {
  if (!instance) instance = new CounterDB();
  return instance;
}
/** Tests use a fresh database per case. */
export function setDb(db: CounterDB) {
  instance = db;
}
