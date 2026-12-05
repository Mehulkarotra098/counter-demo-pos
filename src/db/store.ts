/**
 * The small table API the engine (repo.ts), the seed, the exports and the screens use. It keeps the shape of the
 * Dexie calls the browser-only demo was written against, so the ledger logic ports unchanged. Two implementations:
 *
 * - `MemoryDb` (src/db/memory.ts): in memory. The browser's live mirror of the server, and the unit tests.
 * - `PgDb` (src/server/pgdb.ts): Neon Postgres, the system of record. Server only.
 *
 * Ordering follows Dexie: `toArray()` is primary-key order, `where(f).equals(v)` is primary-key order within the
 * match, `orderBy(f)` skips records that have no value for `f`.
 */
export type Key = string | number;
export type Mode = 'r' | 'rw';

export interface Collection<T> {
  filter(fn: (x: T) => boolean): Collection<T>;
  reverse(): Collection<T>;
  first(): Promise<T | undefined>;
  last(): Promise<T | undefined>;
  toArray(): Promise<T[]>;
  count(): Promise<number>;
  sortBy(field: string): Promise<T[]>;
}

export interface WhereClause<T> {
  equals(value: Key | boolean): Collection<T>;
  anyOf(values: readonly Key[]): Collection<T>;
}

export interface Table<T> {
  readonly name: string;
  get(key: string): Promise<T | undefined>;
  bulkGet(keys: readonly string[]): Promise<(T | undefined)[]>;
  add(item: T): Promise<string>;
  put(item: T): Promise<string>;
  bulkAdd(items: readonly T[]): Promise<void>;
  bulkPut(items: readonly T[]): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  count(): Promise<number>;
  toArray(): Promise<T[]>;
  where(field: string): WhereClause<T>;
  filter(fn: (x: T) => boolean): Collection<T>;
  orderBy(field: string): Collection<T>;
}

/** Thrown when a unique index (or primary key) would be broken. The whole transaction is rolled back. */
export class ConstraintError extends Error {
  override name = 'ConstraintError';
}

// ---------- helpers shared by both implementations ----------

const fieldOf = (x: unknown, field: string): unknown => (x as Record<string, unknown> | null)?.[field];

/** IndexedDB-style key comparison for the values this app indexes: numbers before strings. */
export function compareKeys(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}
const indexable = (v: unknown) => typeof v === 'string' || typeof v === 'number';

/**
 * A lazy query over rows fetched by `load` (already in the right base order). Filters, reverse and sorting run in
 * JavaScript, which is fine at the size of one outlet's data.
 */
export class LazyCollection<T> implements Collection<T> {
  constructor(
    private readonly load: () => Promise<T[]>,
    private readonly filters: ((x: T) => boolean)[] = [],
    private readonly reversed = false,
  ) {}
  private async rows(): Promise<T[]> {
    let rows = await this.load();
    for (const f of this.filters) rows = rows.filter(f);
    return this.reversed ? rows.slice().reverse() : rows;
  }
  filter(fn: (x: T) => boolean): Collection<T> {
    return new LazyCollection(this.load, [...this.filters, fn], this.reversed);
  }
  reverse(): Collection<T> {
    return new LazyCollection(this.load, this.filters, !this.reversed);
  }
  async first() {
    return (await this.rows())[0];
  }
  async last() {
    const r = await this.rows();
    return r[r.length - 1];
  }
  toArray() {
    return this.rows();
  }
  async count() {
    return (await this.rows()).length;
  }
  async sortBy(field: string) {
    // Dexie sorts ascending, or descending after reverse(). Stable, so ties keep the base order.
    const rows = await this.load();
    let out = rows;
    for (const f of this.filters) out = out.filter(f);
    const sorted = out.slice().sort((a, b) => compareKeys(fieldOf(a, field), fieldOf(b, field)));
    return this.reversed ? sorted.reverse() : sorted;
  }
}

/** Primary-key order, then (for orderBy) the index order, skipping records without the field, as IndexedDB does. */
export function orderRows<T>(rows: T[], field: string): T[] {
  return rows.filter((r) => indexable(fieldOf(r, field))).sort((a, b) => compareKeys(fieldOf(a, field), fieldOf(b, field)));
}
export function matchRows<T>(rows: T[], field: string, values: readonly unknown[]): T[] {
  const set = new Set(values.map((v) => `${typeof v}:${String(v)}`));
  return rows.filter((r) => {
    const v = fieldOf(r, field);
    return (indexable(v) || typeof v === 'boolean') && set.has(`${typeof v}:${String(v)}`);
  });
}
export { fieldOf };
