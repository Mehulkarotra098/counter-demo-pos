import { PEOPLE } from '../../../../domain/demo';
import { readChanges } from '../../../../server/sync';
import { OPS } from '../../../../server/ops';
import { errorResponse, json, useServerDb } from '../../../../server/http';

/**
 * POST /api/rpc/<operation>
 * Body: { args: [...], role: 'cashier' | 'manager', since?: number, epoch?: string }
 *
 * Runs one engine operation as one Postgres transaction and answers with its result plus every change the device
 * hasn't seen yet, so the screen that asked is up to date the moment the promise resolves.
 */
export async function POST(req: Request, { params }: { params: Promise<{ op: string }> }) {
  const { op } = await params;
  const def = Object.hasOwn(OPS, op) ? OPS[op] : undefined;
  if (!def) return json({ ok: false, kind: 'bad_request', message: `Unknown operation ${op}.` }, 404);
  let body: { args?: unknown; role?: unknown; since?: unknown; epoch?: unknown };
  try { body = await req.json(); } catch { return json({ ok: false, kind: 'bad_request', message: 'The request was not valid JSON.' }, 400); }
  // JSON turns a missing optional argument into null; the engine expects undefined.
  const raw = Array.isArray(body.args) ? body.args.map((a) => (a === null ? undefined : a)) : [];
  while (raw.length && raw[raw.length - 1] === undefined) raw.pop();
  const parsed = def.args.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, kind: 'bad_request', message: `That request was not valid: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'arguments'} ${i.message}`).join('; ')}` }, 400);
  }
  const ctx = { actor: PEOPLE[body.role === 'manager' ? 'manager' : 'cashier'] };
  const db = useServerDb();
  try {
    const args = parsed.data as never[];
    const result = await db.transaction(def.mode, null, () => (def.ctx ? def.fn(ctx as never, ...args) : def.fn(...args)));
    const since = typeof body.since === 'number' ? body.since : 0;
    const sync = await readChanges(since, typeof body.epoch === 'string' ? body.epoch : null);
    return json({ ok: true, result: result ?? null, sync });
  } catch (e) {
    return errorResponse(e, `rpc ${op}`);
  }
}
