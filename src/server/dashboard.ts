import { businessDate } from '../domain/businessDate';
import { SHOWCASE, outletBySlug, type Outlet } from '../domain/outlets';
import { addDays } from '../sim/generate';
import { driver } from './driver';
import { ensureSchema } from './pgdb';
import { ident } from './schema';

/**
 * The owner's view across every restaurant, computed in Postgres from the same ledger the registers write:
 * sales, tenders, refunds, voids, kitchen tickets and shift closes. Nothing is pre-aggregated or invented here;
 * a number on the dashboard is a query over the records.
 *
 * Days are business days in IST (a sale at 01:30 belongs to the day before, as on the register).
 * Amounts are paise.
 */
export type RangeKey = 'today' | 'yesterday' | '7d' | '30d';
export const RANGES: Record<RangeKey, string> = { today: 'Today', yesterday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days' };

export interface Range { key: RangeKey; from: string; to: string; cutoff: string; days: string[] }

export function rangeFor(key: RangeKey, now = Date.now()) {
  const today = businessDate(new Date(now));
  const len = key === '7d' ? 7 : key === '30d' ? 30 : 1;
  const to = key === 'yesterday' ? addDays(today, -1) : today;
  const from = addDays(to, -(len - 1));
  const days = Array.from({ length: len }, (_, i) => addDays(from, i));
  const cur: Range = { key, from, to, cutoff: new Date(now).toISOString(), days };
  // Today is compared with the same weekday last week, up to the same time; other ranges with the period before.
  const prev: Range = key === 'today'
    ? { key, from: addDays(today, -7), to: addDays(today, -7), cutoff: new Date(now - 7 * 86_400_000).toISOString(), days: [addDays(today, -7)] }
    : { key, from: addDays(from, -len), to: addDays(from, -1), cutoff: new Date(now).toISOString(), days: Array.from({ length: len }, (_, i) => addDays(from, i - len)) };
  return { cur, prev, today };
}

const IST = `'Asia/Kolkata'`;
const bdOf = (col: string) => `to_char(((${col})::timestamptz at time zone ${IST}) - interval '4 hours', 'YYYY-MM-DD')`;
const num = (v: unknown) => Number(v ?? 0);

/** One query per restaurant, glued together: every row carries its restaurant's slug. */
function across(outlets: readonly Outlet[], body: (s: string) => string, select = '*', tail = '') {
  const parts = outlets.map((o) => `select '${o.slug}' as slug, x.* from (${body(ident(o.schema))}) x`);
  return `select ${select} from (${parts.join('\nunion all\n')}) u ${tail}`;
}

async function q<T = Record<string, unknown>>(sql: string, params: unknown[]) {
  return (await driver().query<T>(sql, params)).rows;
}

interface Totals {
  sales: number; orders: number; items: number; discount: number; tax: number; dineIn: number;
  refunds: number; refundCount: number; voids: number; cash: number; upi: number; net: number; avgBill: number;
}
const zero = (): Totals => ({ sales: 0, orders: 0, items: 0, discount: 0, tax: 0, dineIn: 0, refunds: 0, refundCount: 0, voids: 0, cash: 0, upi: 0, net: 0, avgBill: 0 });

/** Sales, payments, refunds and voids for a range, per restaurant and day. */
async function daily(outlets: readonly Outlet[], r: Range) {
  const p = [r.from, r.to, r.cutoff];
  const [sales, tenders, refunds, voids] = await Promise.all([
    q(across(outlets, (s) => `select business_date as d, count(*)::int as orders, sum((doc->'totals'->>'total')::bigint) as sales,
        sum((doc->'totals'->>'discount')::bigint) as discount, sum((doc->'totals'->>'tax')::bigint) as tax,
        sum((select coalesce(sum((l->>'qty')::int), 0) from jsonb_array_elements(doc->'lines') l)) as items,
        sum(case when doc->>'orderType' = 'dine-in' then 1 else 0 end) as dine_in
      from ${s}.sales where business_date between $1 and $2 and created_at <= $3 group by 1`), p),
    q(across(outlets, (s) => `select s.business_date as d, t.method, sum((t.doc->>'amount')::bigint) as amount
      from ${s}.tenders t join ${s}.sales s on s.id = t.sale_id
      where t.status = 'confirmed' and s.business_date between $1 and $2 and s.created_at <= $3 group by 1, 2`), p),
    q(across(outlets, (s) => `select ${bdOf('created_at')} as d, count(*)::int as n, sum((doc->>'amount')::bigint) as amount
      from ${s}.refunds where ${bdOf('created_at')} between $1 and $2 and created_at <= $3 group by 1`), p),
    q(across(outlets, (s) => `select ${bdOf('updated_at')} as d, count(*)::int as n
      from ${s}.orders where status = 'voided' and ${bdOf('updated_at')} between $1 and $2 and updated_at <= $3 group by 1`), p),
  ]);
  const rows = new Map<string, Totals & { slug: string; d: string }>();
  const at = (slug: unknown, d: unknown) => {
    const k = `${slug}|${d}`;
    let x = rows.get(k);
    if (!x) rows.set(k, (x = { ...zero(), slug: String(slug), d: String(d) }));
    return x;
  };
  for (const s of sales) Object.assign(at(s.slug, s.d), { orders: num(s.orders), sales: num(s.sales), discount: num(s.discount), tax: num(s.tax), items: num(s.items), dineIn: num(s.dine_in) });
  for (const t of tenders) { const x = at(t.slug, t.d); if (t.method === 'cash') x.cash += num(t.amount); else x.upi += num(t.amount); }
  for (const f of refunds) { const x = at(f.slug, f.d); x.refunds += num(f.amount); x.refundCount += num(f.n); }
  for (const v of voids) at(v.slug, v.d).voids += num(v.n);
  for (const x of rows.values()) { x.net = x.sales - x.refunds; x.avgBill = x.orders ? Math.round(x.sales / x.orders) : 0; }
  return [...rows.values()];
}

function sumUp(list: Totals[]): Totals {
  const t = zero();
  for (const x of list) for (const k of Object.keys(t) as (keyof Totals)[]) if (k !== 'avgBill') t[k] += x[k];
  t.avgBill = t.orders ? Math.round(t.sales / t.orders) : 0;
  return t;
}

export async function dashboard(rangeKey: RangeKey, outletSlug: string | null, now = Date.now()) {
  await ensureSchema();
  const outlets = outletSlug ? [outletBySlug(outletSlug)].filter((o): o is Outlet => !!o?.showcase) : [...SHOWCASE];
  if (!outlets.length) throw new Error('Unknown restaurant.');
  const { cur, prev, today } = rangeFor(rangeKey, now);
  const p = [cur.from, cur.to, cur.cutoff];
  const heatFrom = addDays(cur.to, -27);

  const [curDaily, prevDaily, hourly, prevHourly, heat, items, staff, kitchen, shifts, refunds, voids, discounts, issues, live, status] = await Promise.all([
    daily(outlets, cur),
    daily(outlets, prev),
    q(across(outlets, (s) => `select extract(hour from created_at::timestamptz at time zone ${IST})::int as h, count(*)::int as orders, sum((doc->'totals'->>'total')::bigint) as sales
      from ${s}.sales where business_date between $1 and $2 and created_at <= $3 group by 1`), p),
    q(across(outlets, (s) => `select extract(hour from created_at::timestamptz at time zone ${IST})::int as h, count(*)::int as orders, sum((doc->'totals'->>'total')::bigint) as sales
      from ${s}.sales where business_date between $1 and $2 and created_at <= $3 group by 1`), [prev.from, prev.to, prev.cutoff]),
    q(across(outlets, (s) => `select extract(isodow from created_at::timestamptz at time zone ${IST})::int as dow, extract(hour from created_at::timestamptz at time zone ${IST})::int as h, count(*)::int as orders
      from ${s}.sales where business_date between $1 and $2 and created_at <= $3 group by 1, 2`, 'dow, h, sum(orders)::int as orders', 'group by 1, 2'), [heatFrom, cur.to, cur.cutoff]),
    q(across(outlets, (s) => `select l->>'name' as name, coalesce(m.category, '') as category, sum((l->>'qty')::int) as qty, sum((l->>'total')::bigint) as amount
      from ${s}.sales x cross join jsonb_array_elements(x.doc->'lines') l left join ${s}.menu m on m.id = l->>'itemId'
      where x.business_date between $1 and $2 and x.created_at <= $3 group by 1, 2`), p),
    q(across(outlets, (s) => `select doc->>'cashier' as name, count(*)::int as orders, sum((doc->'totals'->>'total')::bigint) as sales
      from ${s}.sales where business_date between $1 and $2 and created_at <= $3 group by 1`), p),
    q(across(outlets, (s) => `select count(*)::int as tickets,
        avg(extract(epoch from ((doc->>'statusAt')::timestamptz - (doc->>'createdAt')::timestamptz)) / 60) as avg_min,
        percentile_cont(0.9) within group (order by extract(epoch from ((doc->>'statusAt')::timestamptz - (doc->>'createdAt')::timestamptz)) / 60) as p90_min,
        sum(case when (doc->>'statusAt')::timestamptz - (doc->>'createdAt')::timestamptz > interval '15 minutes' then 1 else 0 end)::int as late
      from ${s}.tickets where status = 'ready' and doc->>'kind' = 'new' and ${bdOf('created_at')} between $1 and $2 and created_at <= $3`), p),
    q(across(outlets, (s) => `select business_date as d, doc->>'closedBy' as closed_by, (doc->'close'->>'expectedCash')::bigint as expected,
        (doc->'close'->>'countedCash')::bigint as counted, (doc->'close'->>'variance')::bigint as variance, doc->'close'->>'explanation' as explanation,
        doc->'close'->>'closedAt' as closed_at, (doc->'close'->>'salesCount')::int as sales_count
      from ${s}.shifts where status = 'closed' and business_date between $1 and $2`, '*', 'order by closed_at desc limit 40'), [cur.from, cur.to]),
    q(across(outlets, (s) => `select doc->>'receiptNo' as receipt, (doc->>'amount')::bigint as amount, doc->>'reason' as reason, doc->>'approvedBy' as by, created_at as at
      from ${s}.refunds where ${bdOf('created_at')} between $1 and $2 and created_at <= $3`, '*', 'order by at desc limit 12'), p),
    q(across(outlets, (s) => `select doc->'void'->>'reason' as reason, doc->'void'->>'approvedBy' as by, updated_at as at,
        (select coalesce(sum((l->>'qty')::int * (l->>'unitPrice')::bigint), 0) from jsonb_array_elements(doc->'lines') l) as amount
      from ${s}.orders where status = 'voided' and ${bdOf('updated_at')} between $1 and $2 and updated_at <= $3`, '*', 'order by at desc limit 12'), p),
    q(across(outlets, (s) => `select receipt_no as receipt, (doc->'totals'->>'discount')::bigint as amount, doc->'discount'->>'reason' as reason, doc->'discount'->>'approvedBy' as by, created_at as at
      from ${s}.sales where (doc->'totals'->>'discount')::bigint > 0 and business_date between $1 and $2 and created_at <= $3`, '*', 'order by at desc limit 12'), p),
    q(across(outlets, (s) => `select kind, doc->>'message' as message, (doc->>'amount')::bigint as amount, created_at as at from ${s}.issues where status = 'open'`, '*', 'order by at desc limit 12'), []),
    q(across(outlets, (s) => `select x.receipt_no as receipt, x.created_at as at, (x.doc->'totals'->>'total')::bigint as total, x.doc->>'cashier' as cashier,
        x.doc->>'orderType' as type, (select string_agg((l->>'qty') || '× ' || (l->>'name'), ', ') from jsonb_array_elements(x.doc->'lines') l) as items,
        (select t.method from ${s}.tenders t where t.sale_id = x.id and t.status = 'confirmed' limit 1) as method
      from (select * from ${s}.sales order by created_at desc limit 12) x`, '*', 'order by at desc limit 16'), []),
    q(across(outlets, (s) => `select
        (select opened_at from ${s}.shifts where status = 'open' order by opened_at desc limit 1) as shift_opened,
        (select doc->>'openedBy' from ${s}.shifts where status = 'open' order by opened_at desc limit 1) as shift_by,
        (select count(*)::int from ${s}.tickets where status in ('new', 'preparing')) as queue,
        (select max(created_at) from ${s}.sales) as last_sale,
        (select count(*)::int from ${s}.sales where business_date = $1) as today_orders,
        (select coalesce(sum((doc->'totals'->>'total')::bigint), 0) from ${s}.sales where business_date = $1) as today_sales,
        (select count(*)::int from ${s}.issues where status = 'open') as open_issues,
        (select count(*)::int from ${s}.menu where (doc->>'available')::boolean = false) as sold_out`), [today]),
  ]);

  const byOutlet = outlets.map((o) => {
    const cu = sumUp(curDaily.filter((x) => x.slug === o.slug));
    const pr = sumUp(prevDaily.filter((x) => x.slug === o.slug));
    const k = kitchen.find((x) => x.slug === o.slug);
    const st = status.find((x) => x.slug === o.slug);
    const variance = shifts.filter((x) => x.slug === o.slug).reduce((a, x) => a + num(x.variance), 0);
    return {
      slug: o.slug, name: o.name, city: o.city, area: o.area, cuisine: o.cuisine, accent: o.accent,
      ...cu, prev: pr, variance,
      kitchen: { tickets: num(k?.tickets), avgMin: num(k?.avg_min), p90Min: num(k?.p90_min), late: num(k?.late) },
      live: {
        shiftOpenedAt: (st?.shift_opened as string) ?? null, shiftBy: (st?.shift_by as string) ?? null, queue: num(st?.queue),
        lastSaleAt: (st?.last_sale as string) ?? null, todayOrders: num(st?.today_orders), todaySales: num(st?.today_sales),
        openIssues: num(st?.open_issues), soldOut: num(st?.sold_out),
      },
    };
  });

  const series = cur.days.map((d) => ({
    d, perOutlet: Object.fromEntries(outlets.map((o) => {
      const x = curDaily.find((r) => r.slug === o.slug && r.d === d);
      return [o.slug, { sales: x?.sales ?? 0, orders: x?.orders ?? 0, net: x?.net ?? 0 }];
    })),
  }));
  const hours = (rows: Record<string, unknown>[]) => Array.from({ length: 24 }, (_, h) => {
    const at = rows.filter((r) => num(r.h) === h);
    return { h, orders: at.reduce((a, r) => a + num(r.orders), 0), sales: at.reduce((a, r) => a + num(r.sales), 0), perOutlet: Object.fromEntries(outlets.map((o) => [o.slug, at.filter((r) => r.slug === o.slug).reduce((a, r) => a + num(r.sales), 0)])) };
  });

  const itemMap = new Map<string, { name: string; category: string; qty: number; amount: number; outlets: Set<string> }>();
  for (const it of items) {
    const key = `${it.name}`;
    const x = itemMap.get(key) ?? { name: String(it.name), category: String(it.category), qty: 0, amount: 0, outlets: new Set<string>() };
    x.qty += num(it.qty); x.amount += num(it.amount); x.outlets.add(String(it.slug));
    itemMap.set(key, x);
  }
  const allItems = [...itemMap.values()].map((x) => ({ ...x, outlets: [...x.outlets] }));
  const catMap = new Map<string, number>();
  for (const it of items) catMap.set(String(it.category || 'Other'), (catMap.get(String(it.category || 'Other')) ?? 0) + num(it.amount));

  const total = sumUp(curDaily);
  const prevTotal = sumUp(prevDaily);
  return {
    generatedAt: new Date(now).toISOString(),
    range: { ...cur, label: RANGES[rangeKey] }, prevRange: prev, today,
    scope: outletSlug ?? 'all',
    outlets: byOutlet,
    kpis: total, prevKpis: prevTotal,
    series,
    daily: curDaily.sort((a, b) => b.d.localeCompare(a.d) || a.slug.localeCompare(b.slug)),
    hourly: hours(hourly), prevHourly: hours(prevHourly),
    heatmap: heat.map((x) => ({ dow: num(x.dow), h: num(x.h), orders: num(x.orders) })), heatmapFrom: heatFrom,
    topItems: allItems.sort((a, b) => b.amount - a.amount).slice(0, 12),
    slowItems: allItems.sort((a, b) => a.amount - b.amount).slice(0, 5),
    categories: [...catMap.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    staff: staff.map((x) => ({ name: String(x.name), slug: String(x.slug), orders: num(x.orders), sales: num(x.sales) })).sort((a, b) => b.sales - a.sales).slice(0, 10),
    shifts: shifts.map((x) => ({ slug: String(x.slug), d: String(x.d), closedBy: String(x.closed_by ?? ''), expected: num(x.expected), counted: num(x.counted), variance: num(x.variance), explanation: String(x.explanation ?? ''), closedAt: String(x.closed_at ?? ''), salesCount: num(x.sales_count) })),
    exceptions: {
      refunds: refunds.map((x) => ({ slug: String(x.slug), receipt: String(x.receipt), amount: num(x.amount), reason: String(x.reason ?? ''), by: String(x.by ?? ''), at: String(x.at) })),
      voids: voids.map((x) => ({ slug: String(x.slug), amount: num(x.amount), reason: String(x.reason ?? ''), by: String(x.by ?? ''), at: String(x.at) })),
      discounts: discounts.map((x) => ({ slug: String(x.slug), receipt: String(x.receipt), amount: num(x.amount), reason: String(x.reason ?? ''), by: String(x.by ?? ''), at: String(x.at) })),
      issues: issues.map((x) => ({ slug: String(x.slug), kind: String(x.kind), message: String(x.message ?? ''), amount: num(x.amount), at: String(x.at) })),
    },
    live: live.map((x) => ({ slug: String(x.slug), receipt: String(x.receipt), at: String(x.at), total: num(x.total), cashier: String(x.cashier ?? ''), type: String(x.type ?? ''), items: String(x.items ?? ''), method: String(x.method ?? '') })),
  };
}
export type Dashboard = Awaited<ReturnType<typeof dashboard>>;

/** The restaurant cards on the home page: who is open, today so far, and whether demo history exists. */
export async function outletsSummary(now = Date.now()) {
  await ensureSchema();
  const today = businessDate(new Date(now));
  const rows = await q(across(SHOWCASE, (s) => `select
      (select count(*)::int from ${s}.sales where business_date = $1) as orders,
      (select coalesce(sum((doc->'totals'->>'total')::bigint), 0) from ${s}.sales where business_date = $1) as sales,
      (select count(*)::int from ${s}.tickets where status in ('new', 'preparing')) as queue,
      (select count(*)::int from ${s}.shifts where status = 'open') as open_shifts,
      (select max(created_at) from ${s}.sales) as last_sale,
      (select doc->>'value' from ${s}.meta where key = 'demoBuiltAt') as built_at`), [today]);
  return SHOWCASE.map((o) => {
    const r = rows.find((x) => x.slug === o.slug);
    return {
      slug: o.slug, name: o.name, area: o.area, city: o.city, cuisine: o.cuisine, tagline: o.tagline, accent: o.accent,
      open: num(r?.open_shifts) > 0, todayOrders: num(r?.orders), todaySales: num(r?.sales), queue: num(r?.queue),
      lastSaleAt: (r?.last_sale as string) ?? null, builtAt: (r?.built_at as string) ?? null,
    };
  });
}
export type OutletSummary = Awaited<ReturnType<typeof outletsSummary>>[number];
