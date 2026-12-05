import { LEDGER_TABLES, TABLES, type CounterDb, type LedgerTable, type Rows, type TableSpec } from './db';
import {
  ConstraintError, LazyCollection, compareKeys, fieldOf, matchRows, orderRows, type Collection, type Key, type Mode, type Table, type WhereClause,
} from './store';

/** The part of Node's AsyncLocalStorage that MemoryDb needs. Lets tests run nested and concurrent transactions. */
export interface TxScope {
  getStore(): unknown;
  run<R>(store: unknown, fn: () => R): R;
}

type Data = Record<LedgerTable, Map<string, unknown>>;
const clone = <T>(x: T): T => structuredClone(x);
const emptyData = (): Data => Object.fromEntries(LEDGER_TABLES.map((t) => [t, new Map()])) as Data;

/**
 * An in-memory database with the same API as the Postgres one.
 *
 * - In the browser it is the live mirror of the server: screens read from it, and the sync loop applies the
 *   server's changes with `replaceAll` / `applyRows`. Screens never write to it directly.
 * - In tests it stands in for Postgres. With a `scope`, transactions are serialised, can nest, and roll back
 *   everything on error, so the ledger tests exercise the same all-or-nothing rules as on Neon.
 */
export class MemoryDb {
  private data: Data = emptyData();
  private lock: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  private ver = 0;

  constructor(private readonly scope?: TxScope) {
    for (const t of LEDGER_TABLES) (this as unknown as Record<string, unknown>)[t] = new MemTable(this, t, TABLES[t]);
  }

  /** Typed view: MemoryDb has a table property per ledger table. */
  asDb(): CounterDb & MemoryDb {
    return this as unknown as CounterDb & MemoryDb;
  }

  table(name: LedgerTable): Table<unknown> {
    return (this as unknown as Record<string, Table<unknown>>)[name]!;
  }

  // ---------- change notification (for useLiveQuery) ----------
  get version() {
    return this.ver;
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  /** @internal */
  changed() {
    this.ver++;
    this.listeners.forEach((l) => l());
  }

  // ---------- raw access used by MemTable ----------
  /** @internal */
  rows(name: LedgerTable) {
    return this.data[name];
  }

  // ---------- mirror updates (browser) ----------
  /** Replaces every table with a full snapshot from the server. */
  replaceAll(tables: Partial<Record<LedgerTable, unknown[]>>) {
    const next = emptyData();
    for (const t of LEDGER_TABLES) for (const r of tables[t] ?? []) next[t].set(String(fieldOf(r, TABLES[t].key)), r);
    this.data = next;
    this.changed();
  }
  /** Applies changed rows and deletions from the server, then notifies once. */
  applyRows(rows: Partial<Record<LedgerTable, unknown[]>>, deletes: Partial<Record<LedgerTable, string[]>>) {
    let n = 0;
    for (const t of LEDGER_TABLES) {
      for (const r of rows[t] ?? []) { this.data[t].set(String(fieldOf(r, TABLES[t].key)), r); n++; }
      for (const k of deletes[t] ?? []) { this.data[t].delete(k); n++; }
    }
    if (n) this.changed();
  }

  // ---------- transactions ----------
  private inTx() {
    return !!this.scope && this.scope.getStore() === this;
  }
  /** @internal Runs a single write outside any transaction as its own tiny transaction. */
  autoTx<R>(fn: () => R): Promise<Awaited<R>> {
    return this.inTx() || !this.scope ? Promise.resolve(fn()) as Promise<Awaited<R>> : this.transaction('rw', null, async () => fn());
  }

  transaction<R>(_mode: Mode, ...rest: unknown[]): Promise<R> {
    const fn = rest[rest.length - 1] as () => Promise<R>;
    if (!this.scope || this.inTx()) return fn();
    const scope = this.scope;
    const run = async () => {
      // Records are cloned on every write and read, so copying the maps is enough to roll back.
      const snapshot = Object.fromEntries(LEDGER_TABLES.map((t) => [t, new Map(this.data[t])])) as Data;
      const before = this.ver;
      try {
        return await scope.run(this, fn);
      } catch (e) {
        this.data = snapshot;
        if (this.ver !== before) this.changed();
        throw e;
      }
    };
    const result = this.lock.then(run, run);
    this.lock = result.then(() => undefined, () => undefined);
    return result;
  }
}

class MemTable<T> implements Table<T> {
  constructor(private readonly db: MemoryDb, readonly name: LedgerTable, private readonly spec: TableSpec) {}

  private map() {
    return this.db.rows(this.name);
  }
  private keyOf(item: T): string {
    const k = fieldOf(item, this.spec.key);
    if (typeof k !== 'string' || !k) throw new ConstraintError(`${this.name}: missing primary key ${this.spec.key}.`);
    return k;
  }
  private all(): T[] {
    return this.sorted([...this.map().entries()]);
  }
  /** Rows whose `field` is one of `values`, in key order: matched first, so only the matches are copied. */
  private matching(field: string, values: readonly unknown[]): T[] {
    const entries = [...this.map().entries()];
    const keep = new Set(matchRows(entries.map(([, v]) => v), field, values));
    return this.sorted(entries.filter(([, v]) => keep.has(v)));
  }
  private sorted(entries: [string, unknown][]): T[] {
    return entries.sort((a, b) => compareKeys(a[0], b[0])).map(([, v]) => clone(v) as T);
  }
  private checkUnique(item: T, key: string) {
    for (const f of this.spec.unique) {
      const v = fieldOf(item, f);
      if (v === undefined || v === null) continue;
      for (const [k, other] of this.map()) {
        if (k !== key && fieldOf(other, f) === v) throw new ConstraintError(`${this.name}: ${f} "${String(v)}" already exists.`);
      }
    }
  }
  private write(item: T, mustBeNew: boolean): string {
    const key = this.keyOf(item);
    if (mustBeNew && this.map().has(key)) throw new ConstraintError(`${this.name}: key "${key}" already exists.`);
    this.checkUnique(item, key);
    this.map().set(key, clone(item));
    return key;
  }

  async get(key: string) {
    const v = this.map().get(key);
    return v === undefined ? undefined : (clone(v) as T);
  }
  async bulkGet(keys: readonly string[]) {
    return keys.map((k) => { const v = this.map().get(k); return v === undefined ? undefined : (clone(v) as T); });
  }
  add(item: T) {
    return this.db.autoTx(() => { const k = this.write(item, true); this.db.changed(); return k; });
  }
  put(item: T) {
    return this.db.autoTx(() => { const k = this.write(item, false); this.db.changed(); return k; });
  }
  bulkAdd(items: readonly T[]) {
    return this.db.autoTx(() => { for (const i of items) this.write(i, true); this.db.changed(); });
  }
  bulkPut(items: readonly T[]) {
    return this.db.autoTx(() => { for (const i of items) this.write(i, false); this.db.changed(); });
  }
  delete(key: string) {
    return this.db.autoTx(() => { if (this.map().delete(key)) this.db.changed(); });
  }
  clear() {
    return this.db.autoTx(() => { if (this.map().size) { this.map().clear(); this.db.changed(); } });
  }
  async count() {
    return this.map().size;
  }
  async toArray() {
    return this.all();
  }
  where(field: string): WhereClause<T> {
    return {
      equals: (value: Key | boolean) => new LazyCollection(async () => this.matching(field, [value])),
      anyOf: (values: readonly Key[]) => new LazyCollection(async () => orderRows(this.matching(field, values), field)),
    };
  }
  filter(fn: (x: T) => boolean): Collection<T> {
    return new LazyCollection(async () => this.all()).filter(fn);
  }
  orderBy(field: string): Collection<T> {
    return new LazyCollection(async () => orderRows(this.all(), field));
  }
}

/** A fresh in-memory database, typed as the engine expects. */
export function createMemoryDb(scope?: TxScope) {
  return new MemoryDb(scope).asDb();
}
export type { Rows };
