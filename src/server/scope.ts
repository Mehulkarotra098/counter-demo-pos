import { AsyncLocalStorage } from 'node:async_hooks';
import { setScopeResolver, type EngineScope } from '../db/db';
import { outletBySlug, type Outlet } from '../domain/outlets';
import { pgDb } from './pgdb';

/**
 * Each request works on exactly one restaurant. The scope (its database and outlet) travels with the request in
 * AsyncLocalStorage, so the engine's `getDb()` and `getOutlet()` answer for that request only, even when one
 * server process handles requests for several restaurants at the same moment.
 */
const scopes = new AsyncLocalStorage<EngineScope>();
setScopeResolver(() => scopes.getStore());

/** Runs `fn` with the engine pointed at this restaurant's tables on Postgres. */
export function inOutlet<R>(outlet: Outlet, fn: () => Promise<R>): Promise<R> {
  return scopes.run({ db: pgDb(outlet), outlet }, fn);
}
/** Runs `fn` with the engine pointed at another database (the demo generator works in memory this way). */
export function inScope<R>(scope: EngineScope, fn: () => Promise<R>): Promise<R> {
  return scopes.run(scope, fn);
}
/** The restaurant named in a URL, or undefined for a name that isn't on the list. */
export const outletFromSlug = (slug: string): Outlet | undefined => outletBySlug(slug);
