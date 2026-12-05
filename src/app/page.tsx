import { Home } from '../home/Home';
import { outletsSummary } from '../server/dashboard';

/** Home: the demo restaurants with today so far, rendered on the server so the figures are there on first paint. */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const outlets = await outletsSummary().catch((e) => { console.error('[counter] home summary failed', e); return null; });
  return <Home initial={outlets} />;
}
