import { ensureSetup } from '../../../db/repo';
import { readChanges } from '../../../server/sync';
import { errorResponse, json, useServerDb } from '../../../server/http';

/**
 * GET /api/sync?since=<rev>&epoch=<epoch>
 * Everything the device hasn't seen: a full snapshot on first load (or after a reset), otherwise only the rows
 * changed since `since`. Devices poll this every couple of seconds while the screen is in use.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const since = Number(url.searchParams.get('since') ?? 0) || 0;
  const epoch = url.searchParams.get('epoch');
  const db = useServerDb();
  try {
    // First load: make sure the outlet, register and sample menu exist.
    if (since === 0) await db.transaction('rw', null, () => ensureSetup());
    return json({ ok: true, sync: await readChanges(since, epoch) });
  } catch (e) {
    return errorResponse(e, 'sync');
  }
}
