import type {
  AuditEvent, Issue, KitchenTicket, MenuItem, MerchantRecord, Meta, OpRecord, Order, PrintRequest, Refund, Sale, Shift, Tender,
} from '../domain/types';
import { DEFAULT_OUTLET, type Outlet } from '../domain/outlets';
import type { Mode, Table } from './store';

/**
 * The 13 ledger tables, the same ones the browser-only demo kept in IndexedDB. Financial tables (sales, tenders,
 * refunds) are append-only: rows are written once inside a transaction and never edited afterwards (tender status
 * changes only while the tender is still pending).
 *
 * `unique` fields are enforced by the database itself (a Postgres UNIQUE constraint on Neon, a checked index in
 * memory): a second sale for the same order, a reused receipt number or a second refund for a sale fails the
 * whole transaction.
 */
export interface TableSpec {
  /** Field holding the primary key. */
  key: string;
  /** Postgres column for the primary key. */
  keyColumn: string;
  unique: readonly string[];
  /** Fields with their own column and index in Postgres (field name → column name). */
  columns: Readonly<Record<string, string>>;
}

export const TABLES = {
  menu: { key: 'id', keyColumn: 'id', unique: [], columns: { category: 'category', name: 'name' } },
  orders: { key: 'id', keyColumn: 'id', unique: [], columns: { status: 'status', shiftId: 'shift_id', businessDate: 'business_date', updatedAt: 'updated_at', saleId: 'sale_id' } },
  tickets: { key: 'id', keyColumn: 'id', unique: ['code'], columns: { code: 'code', orderId: 'order_id', station: 'station', status: 'status', createdAt: 'created_at' } },
  sales: { key: 'id', keyColumn: 'id', unique: ['orderId', 'receiptNo'], columns: { orderId: 'order_id', receiptNo: 'receipt_no', shiftId: 'shift_id', businessDate: 'business_date', createdAt: 'created_at' } },
  tenders: { key: 'id', keyColumn: 'id', unique: [], columns: { orderId: 'order_id', shiftId: 'shift_id', status: 'status', method: 'method', saleId: 'sale_id', createdAt: 'created_at' } },
  merchant: { key: 'id', keyColumn: 'id', unique: ['ref'], columns: { ref: 'ref', forTenderId: 'for_tender_id', matchedTenderId: 'matched_tender_id', receivedAt: 'received_at' } },
  refunds: { key: 'id', keyColumn: 'id', unique: ['saleId'], columns: { saleId: 'sale_id', shiftId: 'shift_id', createdAt: 'created_at' } },
  shifts: { key: 'id', keyColumn: 'id', unique: [], columns: { status: 'status', registerId: 'register_id', openedAt: 'opened_at', businessDate: 'business_date' } },
  issues: { key: 'id', keyColumn: 'id', unique: [], columns: { status: 'status', kind: 'kind', orderId: 'order_id', createdAt: 'created_at' } },
  prints: { key: 'id', keyColumn: 'id', unique: [], columns: { saleId: 'sale_id', requestedAt: 'requested_at' } },
  audit: { key: 'id', keyColumn: 'id', unique: [], columns: { at: 'at', entity: 'entity', entityId: 'entity_id' } },
  ops: { key: 'opId', keyColumn: 'op_id', unique: [], columns: { kind: 'kind' } },
  meta: { key: 'key', keyColumn: 'key', unique: [], columns: {} },
} as const satisfies Record<string, TableSpec>;

export const LEDGER_TABLES = ['menu', 'orders', 'tickets', 'sales', 'tenders', 'merchant', 'refunds', 'shifts', 'issues', 'prints', 'audit', 'ops', 'meta'] as const;
export type LedgerTable = (typeof LEDGER_TABLES)[number];

/** Tables the browser mirrors. `ops` (idempotency records) stays on the server. */
export const MIRRORED_TABLES: readonly LedgerTable[] = LEDGER_TABLES.filter((t) => t !== 'ops');

export interface Rows {
  menu: MenuItem; orders: Order; tickets: KitchenTicket; sales: Sale; tenders: Tender; merchant: MerchantRecord; refunds: Refund;
  shifts: Shift; issues: Issue; prints: PrintRequest; audit: AuditEvent; ops: OpRecord; meta: Meta;
}

export interface Transactional {
  /**
   * Runs `fn` as one all-or-nothing unit. A call made while a transaction is already running joins it (as Dexie
   * did), so helpers and nested engine calls commit together with their caller.
   */
  transaction<R>(mode: Mode, tables: unknown, fn: () => Promise<R>): Promise<R>;
  transaction<R>(mode: Mode, t1: unknown, t2: unknown, fn: () => Promise<R>): Promise<R>;
}

export type CounterDb = { [K in LedgerTable]: Table<Rows[K]> } & Transactional & {
  table(name: LedgerTable): Table<unknown>;
};

/**
 * What the engine is working on right now: which database, and which outlet (restaurant). On the server each
 * request runs in its own scope (see src/server/scope.ts), so two requests for different restaurants handled by
 * the same process at the same moment can't see each other's database.
 */
export interface EngineScope { db: CounterDb; outlet: Outlet }

let instance: CounterDb | null = null;
let instanceOutlet: Outlet = DEFAULT_OUTLET;
let resolver: (() => EngineScope | undefined) | null = null;

/** The database the engine works on: Postgres on the server, the live mirror in the browser, memory in tests. */
export function getDb(): CounterDb {
  const scoped = resolver?.();
  if (scoped) return scoped.db;
  if (!instance) throw new Error('No database is configured.');
  return instance;
}
/** The outlet the engine is serving: its name and menu are used when the register is first set up. */
export function getOutlet(): Outlet {
  return resolver?.()?.outlet ?? instanceOutlet;
}
export function setDb(db: CounterDb, outlet: Outlet = DEFAULT_OUTLET) {
  instance = db;
  instanceOutlet = outlet;
}
export function hasDb() {
  return instance !== null || !!resolver?.();
}
/** Server only: lets each request carry its own database and outlet. */
export function setScopeResolver(fn: () => EngineScope | undefined) {
  resolver = fn;
}
