import { peopleFor } from '../../../../../../domain/demo';
import { errorResponse, json, unknownOutlet } from '../../../../../../server/http';
import { OPS } from '../../../../../../server/ops';
import { pgDb } from '../../../../../../server/pgdb';
import { inOutlet, outletFromSlug } from '../../../../../../server/scope';
import { readChanges } from '../../../../../../server/sync';

const SHOWCASE_LOCKED = new Set(['resetDemo', 'restoreAll', 'exportAll']);

/**
 * POST /api/o/<restaurant>/rpc/<operation>
 * Body: { args: [...], role: 'cashier' | 'manager', since?: number, epoch?: string }
 *
 * Runs one engine operation for one restaurant as one Postgres transaction and answers with its result plus every
 * change the device hasn't seen yet, so the screen that asked is up to date the moment the promise resolves.
 */
export async function POST(req: Request, { params }: { params: Promise<{ outlet: string; op: string }> }) {
  const { outlet: slug, op } = await params;
  const outlet = outletFromSlug(slug);
  if (!outlet) return unknownOutlet(slug);
  const def = Object.hasOwn(OPS, op) ? OPS[op] : undefined;
  if (!def) return json({ ok: false, kind: 'bad_request', message: `Unknown operation ${op}.` }, 404);
  // The showcase restaurants carry a month of history shared by everyone with the link: it is rebuilt from the
  // owner panel, never wiped, restored or downloaded whole (a month would also exceed a function's 4.5 MB reply).
  if (outlet.showcase && SHOWCASE_LOCKED.has(op)) {
    return json({ ok: false, kind: 'rule', message: `${outlet.name} is a shared demo restaurant: its history is rebuilt from the owner panel, not reset, restored or exported here.` }, 422);
  }
  let body: { args?: unknown; role?: unknown; since?: unknown; epoch?: unknown };
  try { body = await req.json(); } catch { return json({ ok: false, kind: 'bad_request', message: 'The request was not valid JSON.' }, 400); }
  // JSON turns a missing optional argument into null; the engine expects undefined.
  const raw = Array.isArray(body.args) ? body.args.map((a) => (a === null ? undefined : a)) : [];
  while (raw.length && raw[raw.length - 1] === undefined) raw.pop();
  const parsed = def.args.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, kind: 'bad_request', message: `That request was not valid: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'arguments'} ${i.message}`).join('; ')}` }, 400);
  }
  const ctx = { actor: peopleFor(outlet)[body.role === 'manager' ? 'manager' : 'cashier'] };
  try {
    const args = parsed.data as never[];
    const result = await inOutlet(outlet, () =>
      pgDb(outlet).transaction(def.mode, null, () => (def.ctx ? def.fn(ctx as never, ...args) : def.fn(...args))));
    const since = typeof body.since === 'number' ? body.since : 0;
    const sync = await readChanges(outlet, since, typeof body.epoch === 'string' ? body.epoch : null);
    return json({ ok: true, result: result ?? null, sync });
  } catch (e) {
    return errorResponse(e, `rpc ${slug}/${op}`);
  }
}
