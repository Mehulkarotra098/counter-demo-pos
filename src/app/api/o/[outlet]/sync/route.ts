import { ensureSetup } from '../../../../../db/repo';
import { advanceOutlet } from '../../../../../server/demo';
import { errorResponse, inBackground, json, unknownOutlet } from '../../../../../server/http';
import { pgDb } from '../../../../../server/pgdb';
import { inOutlet, outletFromSlug } from '../../../../../server/scope';
import { readChanges } from '../../../../../server/sync';

/**
 * GET /api/o/<restaurant>/sync?since=<rev>&epoch=<epoch>
 * Everything the device hasn't seen: a full snapshot of the working day on first load (or after a reset),
 * otherwise only the rows changed since `since`. Devices poll this every couple of seconds while in use.
 */
export async function GET(req: Request, { params }: { params: Promise<{ outlet: string }> }) {
  const { outlet: slug } = await params;
  const outlet = outletFromSlug(slug);
  if (!outlet) return unknownOutlet(slug);
  const url = new URL(req.url);
  const since = Number(url.searchParams.get('since') ?? 0) || 0;
  const epoch = url.searchParams.get('epoch');
  try {
    // First load: make sure the register and the restaurant's menu exist.
    if (since === 0) await inOutlet(outlet, () => pgDb(outlet).transaction('rw', null, () => ensureSetup()));
    // A demo restaurant keeps trading while someone is looking: its next orders arrive like another register's.
    if (outlet.sim) inBackground(() => advanceOutlet(outlet));
    return json({ ok: true, sync: await readChanges(outlet, since, epoch) });
  } catch (e) {
    return errorResponse(e, `sync ${slug}`);
  }
}
