import { outletsSummary } from '../../../server/dashboard';
import { errorResponse, json } from '../../../server/http';

/** GET /api/outlets: the demo restaurants with today so far, for the home page. */
export async function GET() {
  try {
    return json({ ok: true, outlets: await outletsSummary() });
  } catch (e) {
    return errorResponse(e, 'outlets');
  }
}
