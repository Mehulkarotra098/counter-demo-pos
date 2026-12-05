import { setTimeout as sleep } from 'node:timers/promises';
import { dashboard, type RangeKey } from './dashboard';
import { advanceAll } from './demo';
import { inBackground } from './http';

/**
 * The dashboard, after giving every demo restaurant a moment to trade on to "now". A slow catch-up finishes after
 * the reply (it shows on the next refresh) rather than holding the page.
 */
export async function loadDashboard(range: RangeKey, outlet: string | null) {
  const playing = advanceAll();
  inBackground(() => playing);
  await Promise.race([playing, sleep(3500)]);
  return dashboard(range, outlet);
}
