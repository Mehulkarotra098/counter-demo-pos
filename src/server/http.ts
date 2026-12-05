import { after } from 'next/server';
import { DomainError, OpReusedError } from '../db/repo';
import { ConstraintError } from '../db/store';

export type ErrorKind = 'rule' | 'op_reused' | 'duplicate' | 'bad_request' | 'server';
export interface ApiError { ok: false; kind: ErrorKind; message: string }

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Business-rule refusals are shown to the cashier as they are; anything unexpected is logged and kept generic. */
export function errorResponse(e: unknown, where: string) {
  if (e instanceof OpReusedError) return json({ ok: false, kind: 'op_reused', message: e.message } satisfies ApiError, 409);
  if (e instanceof ConstraintError) return json({ ok: false, kind: 'duplicate', message: e.message } satisfies ApiError, 409);
  if (e instanceof DomainError || (e instanceof Error && e.name === 'OrderLockedError')) {
    return json({ ok: false, kind: 'rule', message: e.message } satisfies ApiError, 422);
  }
  // Plain Errors thrown by the domain helpers (order.ts, tax.ts: "Chai is sold out") carry cashier-facing text too.
  // Driver and network failures are their own classes or carry a `code`, so they fall through to the generic reply.
  if (e instanceof Error && e.constructor === Error && !('code' in e)) {
    return json({ ok: false, kind: 'rule', message: e.message } satisfies ApiError, 422);
  }
  console.error(`[counter] ${where} failed`, e);
  return json({ ok: false, kind: 'server', message: 'The server could not save this. Nothing was saved. Try again in a moment.' } satisfies ApiError, 500);
}

/** For a restaurant name that isn't on the list. */
export const unknownOutlet = (slug: string) => json({ ok: false, kind: 'bad_request', message: `There is no restaurant called ${slug.slice(0, 40)}.` } satisfies ApiError, 404);

/**
 * Work that may finish after the reply has gone. On Vercel `after` keeps the function alive for it; outside a
 * Next.js request (tests, scripts) it simply runs on.
 */
export function inBackground(task: () => Promise<unknown>) {
  const run = () => task().catch((e) => console.error('[counter] background task failed', e));
  try { after(run); } catch { void run(); }
}
