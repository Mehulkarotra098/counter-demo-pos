import { SHOWCASE, outletBySlug } from '../../../../domain/outlets';
import { driver } from '../../../../server/driver';
import { BUILT_KEY, REBUILD_COOLDOWN_MS, rebuildOutlet } from '../../../../server/demo';
import { errorResponse, json } from '../../../../server/http';
import { ensureSchema } from '../../../../server/pgdb';
import { ident } from '../../../../server/schema';

/** Building five restaurants' history takes a while. */
export const maxDuration = 300;

/**
 * POST /api/admin/demo  { action: 'rebuild', outlet: 'all' | <restaurant> }
 * Replaces a demo restaurant's history with a fresh 35 days played through the engine. Open demo feature: anyone
 * with the link can do it, so it is limited to once every 10 minutes per restaurant.
 */
export async function POST(req: Request) {
  let body: { action?: unknown; outlet?: unknown };
  try { body = await req.json(); } catch { return json({ ok: false, kind: 'bad_request', message: 'The request was not valid JSON.' }, 400); }
  if (body.action !== 'rebuild') return json({ ok: false, kind: 'bad_request', message: 'Unknown action.' }, 400);
  const targets = body.outlet === 'all' ? [...SHOWCASE] : [outletBySlug(String(body.outlet))].filter((o) => o?.showcase);
  if (!targets.length) return json({ ok: false, kind: 'bad_request', message: 'Unknown restaurant.' }, 404);
  try {
    await ensureSchema();
    const results = [];
    for (const o of targets) {
      const r = await driver().query<{ at: string | null }>(`select doc->>'value' as at from ${ident(o!.schema)}.meta where key = $1`, [BUILT_KEY]);
      const at = r.rows[0]?.at ? Date.parse(r.rows[0].at) : 0;
      if (Date.now() - at < REBUILD_COOLDOWN_MS) { results.push({ outlet: o!.slug, skipped: `rebuilt ${Math.round((Date.now() - at) / 60_000)} min ago` }); continue; }
      results.push(await rebuildOutlet(o!));
    }
    return json({ ok: true, results });
  } catch (e) {
    return errorResponse(e, 'demo rebuild');
  }
}
