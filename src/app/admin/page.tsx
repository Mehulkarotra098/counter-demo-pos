import type { Metadata } from 'next';
import { AdminApp } from '../../admin/AdminApp';
import { outletBySlug } from '../../domain/outlets';
import { loadDashboard } from '../../server/admin';
import { RANGES, type RangeKey } from '../../server/dashboard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Owner dashboard · Counter Demo' };

/** /admin?range=today|yesterday|7d|30d&outlet=<restaurant>: the owner's panel, first view rendered on the server. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const r = typeof sp.range === 'string' && Object.hasOwn(RANGES, sp.range) ? (sp.range as RangeKey) : 'today';
  const o = typeof sp.outlet === 'string' && outletBySlug(sp.outlet)?.showcase ? sp.outlet : 'all';
  const initial = await loadDashboard(r, o === 'all' ? null : o).catch((e) => { console.error('[counter] admin page', e); return null; });
  return <AdminApp initial={initial} range={r} outlet={o} />;
}
