import { loadDashboard } from '../../../../server/admin';
import { RANGES, type RangeKey } from '../../../../server/dashboard';
import { errorResponse, json } from '../../../../server/http';

/**
 * GET /api/admin/dashboard?range=today|yesterday|7d|30d&outlet=all|<restaurant>
 * The owner's view across restaurants. Each restaurant is first played on to "now" (briefly: a slow one finishes
 * after the reply and shows on the next refresh).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const r = url.searchParams.get('range') ?? 'today';
  const range: RangeKey = Object.hasOwn(RANGES, r) ? (r as RangeKey) : 'today';
  const o = url.searchParams.get('outlet');
  try {
    return json({ ok: true, dashboard: await loadDashboard(range, o && o !== 'all' ? o : null) });
  } catch (e) {
    if (e instanceof Error && e.message === 'Unknown restaurant.') return json({ ok: false, kind: 'bad_request', message: e.message }, 404);
    return errorResponse(e, 'dashboard');
  }
}
