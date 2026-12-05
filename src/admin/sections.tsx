'use client';
import type { ReactNode } from 'react';
import { formatINR, formatPrice, formatSignedINR, toRupeeString } from '../domain/money';
import { outletBySlug } from '../domain/outlets';
import type { Dashboard } from '../server/dashboard';
import { Icon } from '../ui/components/icons';
import { ago, compactINR, dayLabel, fmtPct, hourLabel, istTime, pctChange, shortDayLabel } from '../ui/format';
import { BarList, ChartCard, Columns, Heatmap, Legend, SegmentedBar, Sparkline, type Series } from './charts';

type D = Dashboard;
const wholeINR = (p: number) => formatPrice(Math.round(p / 100) * 100);
const name = (slug: string) => outletBySlug(slug)?.name ?? slug;
const accent = (slug: string) => outletBySlug(slug)?.accent ?? '#5B6478';
const UPI = '#254AE4';
const CASH = '#526078';
const ISSUE_LABEL: Record<string, string> = {
  upi_superseded: 'UPI abandoned, paid in cash',
  possible_duplicate_collection: 'Possibly paid twice',
  unmatched_merchant_record: 'UPI received with no matching sale',
  amount_mismatch: 'UPI amount does not match the bill',
  late_payment: 'UPI arrived after the order was settled',
};
const DOW = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function compareLabel(d: D) {
  switch (d.range.key) {
    case 'today': return `vs ${dayLabel(d.prevRange.from).split(',')[0]} last week, same time`;
    case 'yesterday': return 'vs the day before';
    case '7d': return 'vs the 7 days before';
    default: return 'vs the 30 days before';
  }
}

/** Signed change with an arrow and words, coloured by whether that direction is good. */
function Delta({ cur, prev, upIsGood = true, label }: { cur: number; prev: number; upIsGood?: boolean; label?: string }) {
  const p = pctChange(cur, prev);
  if (p === null) return <span className="delta none">No earlier data to compare</span>;
  const good = Math.abs(p) < 0.5 ? null : (p > 0) === upIsGood;
  return (
    <span className={`delta ${good === null ? 'flat' : good ? 'good' : 'bad'}`}>
      <span className="delta-v"><span aria-hidden="true">{p > 0.5 ? '▲' : p < -0.5 ? '▼' : '■'}</span> {fmtPct(p)}</span>{label ? <span className="delta-label"> {label}</span> : null}
    </span>
  );
}

function Tile({ label, value, sub, delta }: { label: string; value: ReactNode; sub?: ReactNode; delta?: ReactNode }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {delta}
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

function OutletName({ slug }: { slug: string }) {
  return <span className="oname"><span className="dot" style={{ background: accent(slug) }} aria-hidden="true" />{name(slug)}</span>;
}

function seriesFor(d: D): Series[] {
  return d.outlets.map((o) => ({ key: o.slug, label: o.name, color: o.accent }));
}

/** The sales chart: hours for a single day, days for a longer range; stacked by restaurant. */
function SalesChart({ d }: { d: D }) {
  const series = seriesFor(d);
  if (d.range.days.length === 1) {
    const active = d.hourly.map((x, i) => (x.orders || d.prevHourly[i]!.orders ? i : -1)).filter((i) => i >= 0);
    const from = Math.min(7, ...active);
    const to = Math.max(22, ...active);
    const hours = d.hourly.slice(from, to + 1);
    const prev = d.prevHourly.slice(from, to + 1);
    const cmp = d.range.key === 'today' ? 'Same day last week' : 'The day before';
    return (
      <ChartCard
        title="Sales by hour" sub={<>{d.range.label}, {dayLabel(d.range.from)} · dashed line: {cmp.toLowerCase()}</>}
        table={() => (
          <table className="atable"><thead><tr><th>Hour</th>{series.map((s) => <th key={s.key} className="n">{s.label}</th>)}<th className="n">Total</th><th className="n">{cmp}</th></tr></thead>
            <tbody>{hours.map((h, i) => <tr key={h.h}><td>{hourLabel(h.h)}</td>{series.map((s) => <td key={s.key} className="n">{wholeINR(h.perOutlet[s.key] ?? 0)}</td>)}<td className="n">{wholeINR(h.sales)}</td><td className="n">{wholeINR(prev[i]!.sales)}</td></tr>)}</tbody></table>
        )}
      >
        <Legend series={[...series, ...(series.length ? [{ key: 'cmp', label: cmp, color: '#8A94A6', dash: true }] : [])]} />
        <Columns
          labels={hours.map((h) => hourLabel(h.h))} series={series} value={(i, k) => hours[i]!.perOutlet[k] ?? 0} format={compactINR}
          compare={prev.map((p) => p.sales)} compareLabel={cmp} showEvery={2}
          describe={`Sales by hour for ${d.range.label.toLowerCase()}, ${series.length > 1 ? 'stacked by restaurant' : series[0]?.label}. Peak ${hourLabel(hours.reduce((a, h) => (h.sales > a.sales ? h : a), hours[0]!).h)}.`}
        />
      </ChartCard>
    );
  }
  return (
    <ChartCard
      title="Sales by day" sub={<>{d.range.label}: {shortDayLabel(d.range.from)} to {shortDayLabel(d.range.to)}{series.length > 1 ? ', stacked by restaurant' : ''}</>}
      table={() => (
        <table className="atable"><thead><tr><th>Day</th>{series.map((s) => <th key={s.key} className="n">{s.label}</th>)}<th className="n">Total</th></tr></thead>
          <tbody>{d.series.map((x) => <tr key={x.d}><td>{dayLabel(x.d)}</td>{series.map((s) => <td key={s.key} className="n">{wholeINR(x.perOutlet[s.key]?.sales ?? 0)}</td>)}<td className="n">{wholeINR(series.reduce((a, s) => a + (x.perOutlet[s.key]?.sales ?? 0), 0))}</td></tr>)}</tbody></table>
      )}
    >
      <Legend series={series} />
      <Columns
        labels={d.series.map((x) => shortDayLabel(x.d))} tipLabels={d.series.map((x) => dayLabel(x.d))} series={series}
        value={(i, k) => d.series[i]!.perOutlet[k]?.sales ?? 0} format={compactINR}
        describe={`Daily sales for ${d.range.label.toLowerCase()}${series.length > 1 ? ', stacked by restaurant' : ''}.`}
      />
    </ChartCard>
  );
}

function Mix({ d }: { d: D }) {
  const k = d.kpis;
  return (
    <ChartCard title="How customers paid and ate" sub={`${d.range.label} · share of sales and orders`}>
      <div className="mix">
        <div>
          <h3>Payment</h3>
          <SegmentedBar label="Payment by method" format={compactINR} parts={[{ key: 'upi', label: 'UPI', value: k.upi, color: UPI }, { key: 'cash', label: 'Cash', value: k.cash, color: CASH }]} />
        </div>
        <div>
          <h3>Order type</h3>
          <SegmentedBar label="Orders by type" format={(v) => `${v.toLocaleString('en-IN')} orders`} parts={[{ key: 'dine', label: 'Dine-in', value: k.dineIn, color: '#3D4B63' }, { key: 'take', label: 'Takeaway', value: Math.max(0, k.orders - k.dineIn), color: '#B4BDCB', ink: '#182235' }]} />
        </div>
      </div>
    </ChartCard>
  );
}

function Leaderboard({ d, onPick }: { d: D; onPick: (slug: string) => void }) {
  const total = d.outlets.reduce((a, o) => a + o.net, 0) || 1;
  const top = Math.max(...d.outlets.map((o) => o.net), 1);
  const single = d.range.days.length === 1;
  const spark = (slug: string) => (single ? d.hourly.slice(7, 23).map((h) => h.perOutlet[slug] ?? 0) : d.series.map((x) => x.perOutlet[slug]?.sales ?? 0));
  const ranked = [...d.outlets].sort((a, b) => b.net - a.net);
  return (
    <ChartCard title="Restaurants compared" sub={`${d.range.label} · net sales after refunds, ${compareLabel(d)}`} className="span-12">
      <div className="table-scroll">
        <table className="atable lead">
          <thead><tr><th>Restaurant</th><th className="n">Net sales</th><th className="sharecol opt">Share</th><th className="n">Change</th><th className="n">Orders</th><th className="n opt">Avg bill</th><th className="n opt">UPI</th><th className="n opt">Kitchen</th><th className="opt">Trend</th><th className="opt">Now</th></tr></thead>
          <tbody>
            {ranked.map((o) => (
              <tr key={o.slug}>
                <td><button className="linkbtn" onClick={() => onPick(o.slug)} title={`Show only ${o.name}`}><OutletName slug={o.slug} /></button><div className="cell-sub">{o.city}</div></td>
                <td className="n strong">{wholeINR(o.net)}</td>
                <td className="sharecol opt"><div className="share"><span>{Math.round((o.net / total) * 100)}%</span><i style={{ width: Math.max(2, (o.net / top) * 64), background: o.accent }} aria-hidden="true" /></div></td>
                <td className="n"><Delta cur={o.net} prev={o.prev.net} /></td>
                <td className="n">{o.orders.toLocaleString('en-IN')}</td>
                <td className="n opt">{wholeINR(o.avgBill)}</td>
                <td className="n opt">{o.sales ? Math.round((o.upi / (o.cash + o.upi || 1)) * 100) : 0}%</td>
                <td className="n opt">{o.kitchen.tickets ? `${o.kitchen.avgMin.toFixed(1)} min` : '–'}</td>
                <td className="opt"><Sparkline values={spark(o.slug)} color={o.accent} label={`${o.name} ${single ? 'hourly' : 'daily'} sales trend`} /></td>
                <td className="opt">{o.live.shiftOpenedAt ? <span className="pill ok sm"><span className="live-dot" aria-hidden="true" />Open · {o.live.queue} in kitchen</span> : <span className="pill sm">Closed</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  );
}

function BusyHours({ d }: { d: D }) {
  const val = (dow: number, h: number) => d.heatmap.find((x) => x.dow === dow && x.h === h)?.orders ?? 0;
  const hours = Array.from({ length: 17 }, (_, i) => i + 7);
  const rows = [1, 2, 3, 4, 5, 6, 7];
  return (
    <ChartCard
      title="Busy hours" sub={`Orders by weekday and hour, 4 weeks to ${shortDayLabel(d.range.to)}`} className="span-7"
      table={() => (
        <div className="table-scroll"><table className="atable compact"><thead><tr><th>Day</th>{hours.map((h) => <th key={h} className="n">{hourLabel(h)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r}><td>{DOW[r]}</td>{hours.map((h) => <td key={h} className="n">{val(r, h)}</td>)}</tr>)}</tbody></table></div>
      )}
    >
      <Heatmap rows={rows} cols={hours} value={val} rowLabel={(r) => DOW[r]!} colLabel={hourLabel} unit="orders over 4 weeks" describe="Heatmap of orders by weekday and hour over the last four weeks. Darker means busier." />
    </ChartCard>
  );
}

function TopItems({ d, limit = 8, className = 'span-5' }: { d: D; limit?: number; className?: string }) {
  const multi = d.outlets.length > 1;
  return (
    <ChartCard
      title="Best-selling dishes" sub={`${d.range.label} · by sales`} className={className}
      table={() => (
        <table className="atable"><thead><tr><th>Dish</th><th>Category</th><th className="n">Sold</th><th className="n">Sales</th></tr></thead>
          <tbody>{d.topItems.map((t) => <tr key={t.name}><td>{t.name}</td><td>{t.category}</td><td className="n">{t.qty.toLocaleString('en-IN')}</td><td className="n">{wholeINR(t.amount)}</td></tr>)}</tbody></table>
      )}
    >
      <BarList
        rows={d.topItems.slice(0, limit).map((t) => ({ key: t.name, label: <>{t.name}{multi && <span className="bl-where"> · {t.outlets.map(name).join(', ')}</span>}</>, value: t.amount, note: `${t.qty.toLocaleString('en-IN')} sold · ${t.category}` }))}
        format={compactINR}
      />
    </ChartCard>
  );
}

function LiveFeed({ d, limit = 8, className = 'span-6' }: { d: D; limit?: number; className?: string }) {
  return (
    <section className={`acard ${className}`} aria-labelledby="live-title">
      <header className="acard-head"><div><h2 id="live-title">Latest sales</h2><p className="acard-sub">Across {d.outlets.length > 1 ? 'all restaurants' : name(d.outlets[0]!.slug)}, newest first</p></div></header>
      {d.live.length === 0 ? <p className="empty">No sales yet.</p> : (
        <ul className="feed">
          {d.live.slice(0, limit).map((s) => (
            <li key={`${s.slug}${s.receipt}`}>
              <div className="feed-main">
                <OutletName slug={s.slug} />
                <span className="feed-items">{s.items}</span>
              </div>
              <div className="feed-meta">
                <b>{formatINR(s.total)}</b>
                <span>{s.method === 'upi_sim' ? 'UPI' : 'Cash'} · {s.type === 'dine-in' ? 'Dine-in' : 'Takeaway'}</span>
                <span title={istTime(s.at)}>{s.receipt} · {ago(s.at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Attention({ d }: { d: D }) {
  const items: { key: string; tone: 'bad' | 'warn' | 'ok'; text: ReactNode }[] = [];
  for (const o of d.outlets) {
    const open = d.exceptions.issues.filter((i) => i.slug === o.slug);
    const n = Math.max(o.live.openIssues, open.length);
    if (n) items.push({ key: `i${o.slug}`, tone: 'bad', text: <><OutletName slug={o.slug} />: {n} open payment {n === 1 ? 'issue' : 'issues'}{open.length ? `, ${formatINR(open.reduce((a, i) => a + i.amount, 0))}${n > open.length ? ' in the latest' : ''}` : ''}. Check the merchant app before closing the shift.</> });
  }
  for (const s of d.shifts.filter((x) => x.variance !== 0).slice(0, 4)) items.push({ key: `s${s.slug}${s.d}`, tone: s.variance < 0 ? 'bad' : 'warn', text: <><OutletName slug={s.slug} />: cash {s.variance < 0 ? 'short' : 'over'} {formatINR(Math.abs(s.variance))} at close on {shortDayLabel(s.d)}. “{s.explanation}”</> });
  for (const o of d.outlets) {
    if (o.kitchen.late > 0 && o.kitchen.tickets) items.push({ key: `k${o.slug}`, tone: 'warn', text: <><OutletName slug={o.slug} />: {o.kitchen.late} of {o.kitchen.tickets} kitchen tickets took over 15 minutes.</> });
    if (o.live.soldOut > 0) items.push({ key: `m${o.slug}`, tone: 'warn', text: <><OutletName slug={o.slug} />: {o.live.soldOut} {o.live.soldOut === 1 ? 'dish is' : 'dishes are'} marked sold out.</> });
  }
  const k = d.kpis;
  if (k.refundCount) items.push({ key: 'r', tone: 'warn', text: <>{k.refundCount} {k.refundCount === 1 ? 'refund' : 'refunds'} worth {formatINR(k.refunds)}, each approved by a manager.</> });
  if (k.voids) items.push({ key: 'v', tone: 'warn', text: <>{k.voids} {k.voids === 1 ? 'order was' : 'orders were'} voided before payment.</> });
  return (
    <section className="acard span-6" aria-labelledby="att-title">
      <header className="acard-head"><div><h2 id="att-title">Needs a look</h2><p className="acard-sub">{d.range.label} · cash, kitchen, refunds and open issues</p></div></header>
      {items.length === 0 ? <p className="empty ok"><Icon name="check" size={18} />Nothing needs attention.</p> : (
        <ul className="attn">
          {items.slice(0, 8).map((x) => (
            <li key={x.key} className={x.tone}><Icon name={x.tone === 'bad' ? 'alert' : 'info'} size={18} /><span><span className="sr">{x.tone === 'bad' ? 'Problem: ' : 'Note: '}</span>{x.text}</span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Overview({ d, onPick }: { d: D; onPick: (slug: string) => void }) {
  const k = d.kpis;
  const p = d.prevKpis;
  const cmp = compareLabel(d);
  const pay = k.cash + k.upi || 1;
  return (
    <div className="agrid">
      <section className="acard hero span-4" aria-labelledby="hero-title">
        <h2 id="hero-title" className="kpi-label">Net sales · {d.range.label.toLowerCase()}</h2>
        <div className="hero-value">{wholeINR(k.net)}</div>
        <Delta cur={k.net} prev={p.net} label={cmp} />
        <dl className="hero-break">
          <div><dt>Sales</dt><dd>{wholeINR(k.sales)}</dd></div>
          <div><dt>Refunds</dt><dd>{k.refunds ? `−${wholeINR(k.refunds)}` : wholeINR(0)}</dd></div>
          <div><dt>GST in sales <span className="sr">(synthetic)</span></dt><dd>{wholeINR(k.tax)}</dd></div>
        </dl>
      </section>
      <div className="kpis span-8">
        <Tile label="Orders" value={k.orders.toLocaleString('en-IN')} delta={<Delta cur={k.orders} prev={p.orders} />} />
        <Tile label="Average bill" value={wholeINR(k.avgBill)} delta={<Delta cur={k.avgBill} prev={p.avgBill} />} />
        <Tile label="Items sold" value={k.items.toLocaleString('en-IN')} delta={<Delta cur={k.items} prev={p.items} />} />
        <Tile label="Paid by UPI" value={`${Math.round((k.upi / pay) * 100)}%`} sub={`${compactINR(k.upi)} UPI · ${compactINR(k.cash)} cash`} />
        <Tile label="Discounts" value={wholeINR(k.discount)} sub="Approved by a manager" />
        <Tile label="Refunds" value={wholeINR(k.refunds)} sub={`${k.refundCount} ${k.refundCount === 1 ? 'refund' : 'refunds'}`} />
        <Tile label="Voided orders" value={k.voids.toLocaleString('en-IN')} sub="Cancelled before payment" />
        <Tile label="Kitchen time" value={(() => { const t = d.outlets.reduce((a, o) => a + o.kitchen.tickets, 0); const m = t ? d.outlets.reduce((a, o) => a + o.kitchen.avgMin * o.kitchen.tickets, 0) / t : 0; return t ? `${m.toFixed(1)} min` : '–'; })()} sub="Average, order to ready" />
      </div>
      <div className="span-8"><SalesChart d={d} /></div>
      <div className="span-4"><Mix d={d} /></div>
      {d.outlets.length > 1 && <Leaderboard d={d} onPick={onPick} />}
      <BusyHours d={d} />
      <TopItems d={d} limit={6} />
      <LiveFeed d={d} />
      <Attention d={d} />
    </div>
  );
}

function OutletChart({ d, slug }: { d: D; slug: string }) {
  const o = d.outlets.find((x) => x.slug === slug)!;
  const series = [{ key: slug, label: o.name, color: o.accent }];
  if (d.range.days.length === 1) {
    const hours = d.hourly.slice(7, 24);
    return <Columns labels={hours.map((h) => hourLabel(h.h))} series={series} value={(i) => hours[i]!.perOutlet[slug] ?? 0} format={compactINR} height={150} describe={`${o.name}: sales by hour, ${d.range.label.toLowerCase()}`} />;
  }
  return <Columns labels={d.series.map((x) => shortDayLabel(x.d))} tipLabels={d.series.map((x) => dayLabel(x.d))} series={series} value={(i) => d.series[i]!.perOutlet[slug]?.sales ?? 0} format={compactINR} height={150} describe={`${o.name}: sales by day, ${d.range.label.toLowerCase()}`} />;
}

export function Restaurants({ d, onPick }: { d: D; onPick: (slug: string) => void }) {
  return (
    <div className="agrid">
      {d.outlets.map((o) => {
        const staff = d.staff.filter((s) => s.slug === o.slug).slice(0, 3);
        return (
          <section key={o.slug} className="acard outlet-panel span-6" style={{ ['--accent' as string]: o.accent }} aria-labelledby={`op-${o.slug}`}>
            <header className="acard-head">
              <div><h2 id={`op-${o.slug}`}>{o.name}</h2><p className="acard-sub">{o.area}, {o.city} · {o.cuisine}</p></div>
              {o.live.shiftOpenedAt ? <span className="pill ok"><span className="live-dot" aria-hidden="true" />Open since {istTime(o.live.shiftOpenedAt)}</span> : <span className="pill">Closed</span>}
            </header>
            <div className="op-kpis">
              <Tile label={`Net sales · ${d.range.label.toLowerCase()}`} value={wholeINR(o.net)} delta={<Delta cur={o.net} prev={o.prev.net} />} />
              <Tile label="Orders" value={o.orders.toLocaleString('en-IN')} sub={`Average bill ${wholeINR(o.avgBill)}`} />
              <Tile label="Kitchen" value={o.kitchen.tickets ? `${o.kitchen.avgMin.toFixed(1)} min` : '–'} sub={o.kitchen.tickets ? `9 in 10 within ${Math.ceil(o.kitchen.p90Min)} min · ${o.live.queue} cooking now` : `${o.live.queue} cooking now`} />
            </div>
            <OutletChart d={d} slug={o.slug} />
            <dl className="op-facts">
              <div><dt>Today so far</dt><dd>{wholeINR(o.live.todaySales)} · {o.live.todayOrders} orders</dd></div>
              <div><dt>Last sale</dt><dd>{o.live.lastSaleAt ? `${istTime(o.live.lastSaleAt)} (${ago(o.live.lastSaleAt)})` : 'None yet'}</dd></div>
              <div><dt>Shift opened by</dt><dd>{o.live.shiftBy ?? '–'}</dd></div>
              <div><dt>Cash at closes</dt><dd>{o.variance === 0 ? 'Every count matched' : `${formatSignedINR(o.variance)} across closes`}</dd></div>
              <div><dt>Top cashiers</dt><dd>{staff.length ? staff.map((s) => `${s.name} (${compactINR(s.sales)})`).join(', ') : '–'}</dd></div>
            </dl>
            <div className="oc-actions">
              <a className="btn primary" href={`/r/${o.slug}#/register`}><Icon name="register" size={18} />Register</a>
              <a className="btn" href={`/r/${o.slug}#/kitchen`}><Icon name="kitchen" size={18} />Kitchen</a>
              {d.outlets.length > 1 && <button className="btn ghost" onClick={() => onPick(o.slug)}>Dashboard for {o.name}</button>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function csvCell(v: string | number) {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
function download(name: string, rows: (string | number)[][]) {
  const blob = new Blob([`﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Daily({ d }: { d: D }) {
  const byDay = d.range.days.slice().reverse().map((day) => ({ day, rows: d.daily.filter((x) => x.d === day).sort((a, b) => b.net - a.net) }));
  const t = d.kpis;
  const exportCsv = () => download(`counter-daily-${d.range.from}-to-${d.range.to}.csv`, [
    ['Business date', 'Restaurant', 'Orders', 'Sales after discounts (INR)', 'Discounts (INR)', 'Refunds (INR)', 'Net sales (INR)', 'Cash (INR)', 'UPI (INR)', 'Average bill (INR)', 'Voids'],
    ...d.daily.map((x) => [x.d, name(x.slug), x.orders, toRupeeString(x.sales), toRupeeString(x.discount), toRupeeString(x.refunds), toRupeeString(x.net), toRupeeString(x.cash), toRupeeString(x.upi), toRupeeString(x.avgBill), x.voids]),
  ]);
  const days = d.series.filter((x) => Object.values(x.perOutlet).some((v) => v.orders > 0));
  const dayNet = (x: (typeof d.series)[number]) => Object.values(x.perOutlet).reduce((a, v) => a + v.net, 0);
  const best = days.reduce<(typeof d.series)[number] | null>((a, x) => (!a || dayNet(x) > dayNet(a) ? x : a), null);
  const bestOutlet = [...d.outlets].sort((a, b) => b.net - a.net)[0];
  return (
    <div className="agrid">
      {d.range.days.length > 1 && (
        <div className="kpis span-12">
          <Tile label="Average day" value={wholeINR(days.length ? t.net / days.length : 0)} sub={`Net sales over ${days.length} trading ${days.length === 1 ? 'day' : 'days'}`} />
          <Tile label="Orders a day" value={(days.length ? Math.round(t.orders / days.length) : 0).toLocaleString('en-IN')} sub={`${t.orders.toLocaleString('en-IN')} in all`} />
          <Tile label="Best day" value={best ? wholeINR(dayNet(best)) : '–'} sub={best ? dayLabel(best.d) : 'No sales yet'} />
          {d.outlets.length > 1 && bestOutlet && <Tile label="Top restaurant" value={<OutletName slug={bestOutlet.slug} />} sub={`${wholeINR(bestOutlet.net)} net`} />}
        </div>
      )}
      <SalesChart d={d} />
    <section className="acard" aria-labelledby="daily-title">
      <header className="acard-head">
        <div><h2 id="daily-title">Daily report</h2><p className="acard-sub">{d.range.label} · one row per restaurant per business day (a day runs to 4 am)<span className="phone-only"> · every column is in the CSV</span></p></div>
        <div className="acard-actions"><button className="btn sm" onClick={exportCsv}>Download CSV</button></div>
      </header>
      <div className="table-scroll">
        <table className="atable daily">
          <thead><tr><th>Day</th><th>Restaurant</th><th className="n">Orders</th><th className="n opt">Sales</th><th className="n opt">Discounts</th><th className="n opt">Refunds</th><th className="n">Net sales</th><th className="n opt">Cash</th><th className="n opt">UPI</th><th className="n opt">Avg bill</th><th className="n opt">Voids</th></tr></thead>
          {byDay.map(({ day, rows }) => {
            const s = rows.reduce((a, x) => ({ orders: a.orders + x.orders, sales: a.sales + x.sales, discount: a.discount + x.discount, refunds: a.refunds + x.refunds, net: a.net + x.net, cash: a.cash + x.cash, upi: a.upi + x.upi, voids: a.voids + x.voids }), { orders: 0, sales: 0, discount: 0, refunds: 0, net: 0, cash: 0, upi: 0, voids: 0 });
            return (
              <tbody key={day}>
                {rows.length === 0 && <tr><th scope="row">{dayLabel(day)}</th><td colSpan={10} className="cell-sub">No sales</td></tr>}
                {rows.map((x, i) => (
                  <tr key={x.slug}>
                    {i === 0 ? <th scope="rowgroup" rowSpan={rows.length + (rows.length > 1 ? 1 : 0)}>{dayLabel(day)}</th> : null}
                    <td><OutletName slug={x.slug} /></td>
                    <td className="n">{x.orders}</td><td className="n opt">{wholeINR(x.sales)}</td><td className="n opt">{wholeINR(x.discount)}</td><td className="n opt">{wholeINR(x.refunds)}</td>
                    <td className="n strong">{wholeINR(x.net)}</td><td className="n opt">{wholeINR(x.cash)}</td><td className="n opt">{wholeINR(x.upi)}</td><td className="n opt">{wholeINR(x.avgBill)}</td><td className="n opt">{x.voids}</td>
                  </tr>
                ))}
                {rows.length > 1 && (
                  <tr className="subtotal"><td>All restaurants</td><td className="n">{s.orders}</td><td className="n opt">{wholeINR(s.sales)}</td><td className="n opt">{wholeINR(s.discount)}</td><td className="n opt">{wholeINR(s.refunds)}</td><td className="n strong">{wholeINR(s.net)}</td><td className="n opt">{wholeINR(s.cash)}</td><td className="n opt">{wholeINR(s.upi)}</td><td className="n opt">{wholeINR(s.orders ? s.sales / s.orders : 0)}</td><td className="n opt">{s.voids}</td></tr>
                )}
              </tbody>
            );
          })}
          <tfoot><tr><th colSpan={2}>{d.range.label}</th><td className="n">{t.orders.toLocaleString('en-IN')}</td><td className="n opt">{wholeINR(t.sales)}</td><td className="n opt">{wholeINR(t.discount)}</td><td className="n opt">{wholeINR(t.refunds)}</td><td className="n strong">{wholeINR(t.net)}</td><td className="n opt">{wholeINR(t.cash)}</td><td className="n opt">{wholeINR(t.upi)}</td><td className="n opt">{wholeINR(t.avgBill)}</td><td className="n opt">{t.voids}</td></tr></tfoot>
        </table>
      </div>
    </section>
    </div>
  );
}

export function Live({ d }: { d: D }) {
  return (
    <div className="agrid">
      <LiveFeed d={d} limit={16} className="span-7" />
      <section className="acard span-5" aria-labelledby="now-title">
        <header className="acard-head"><div><h2 id="now-title">Right now</h2><p className="acard-sub">Shifts, kitchens and today so far</p></div></header>
        <ul className="nowlist">
          {d.outlets.map((o) => (
            <li key={o.slug}>
              <OutletName slug={o.slug} />
              <span>{o.live.shiftOpenedAt ? `Open · ${o.live.queue} in kitchen` : 'Closed'}</span>
              <b>{wholeINR(o.live.todaySales)}</b>
              <span className="cell-sub">{o.live.todayOrders} orders today · last {ago(o.live.lastSaleAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function Items({ d }: { d: D }) {
  const catTotal = d.categories.reduce((a, c) => a + c.amount, 0) || 1;
  return (
    <div className="agrid">
      <TopItems d={d} limit={12} className="span-7" />
      <ChartCard title="Sales by category" sub={`${d.range.label} · share of dish sales`} className="span-5"
        table={() => <table className="atable"><thead><tr><th>Category</th><th className="n">Sales</th><th className="n">Share</th></tr></thead><tbody>{d.categories.map((c) => <tr key={c.category}><td>{c.category}</td><td className="n">{wholeINR(c.amount)}</td><td className="n">{Math.round((c.amount / catTotal) * 100)}%</td></tr>)}</tbody></table>}>
        <BarList rows={d.categories.slice(0, 12).map((c) => ({ key: c.category, label: c.category, value: c.amount, note: `${Math.round((c.amount / catTotal) * 100)}% of dish sales` }))} format={compactINR} />
      </ChartCard>
      <section className="acard span-12" aria-labelledby="slow-title">
        <header className="acard-head"><div><h2 id="slow-title">Slowest sellers</h2><p className="acard-sub">{d.range.label} · dishes that sold, but least. Candidates for a menu review.</p></div></header>
        <table className="atable"><thead><tr><th>Dish</th><th>Restaurant</th><th className="opt">Category</th><th className="n">Sold</th><th className="n">Sales</th></tr></thead>
          <tbody>{d.slowItems.map((t) => <tr key={t.name}><td>{t.name}</td><td>{t.outlets.map(name).join(', ')}</td><td className="opt">{t.category}</td><td className="n">{t.qty}</td><td className="n">{wholeINR(t.amount)}</td></tr>)}</tbody></table>
      </section>
    </div>
  );
}

export function Cash({ d }: { d: D }) {
  const ex = d.exceptions;
  const when = (at: string) => (d.range.days.length === 1 ? istTime(at) : `${shortDayLabel(at.slice(0, 10))}, ${istTime(at)}`);
  const list = (title: string, sub: string, rows: { slug: string; receipt?: string; amount: number; reason: string; by: string; at: string }[], empty: string) => (
    <section className="acard span-6" aria-label={title}>
      <header className="acard-head"><div><h2>{title}</h2><p className="acard-sub">{sub}</p></div></header>
      {rows.length === 0 ? <p className="empty">{empty}</p> : (
        <table className="atable"><thead><tr><th>When</th><th>Restaurant</th><th>Reason</th><th className="opt">Approved by</th><th className="n">Amount</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className="nowrap">{when(r.at)}{r.receipt ? <div className="cell-sub">{r.receipt}</div> : null}</td><td><OutletName slug={r.slug} /></td><td>{r.reason}</td><td className="opt">{r.by}</td><td className="n">{formatINR(r.amount)}</td></tr>)}</tbody></table>
      )}
    </section>
  );
  return (
    <div className="agrid top">
      <section className="acard span-12" aria-labelledby="closes-title">
        <header className="acard-head"><div><h2 id="closes-title">Shift closes</h2><p className="acard-sub">{d.range.label} · expected cash from the ledger against what the manager counted</p></div></header>
        {d.shifts.length === 0 ? <p className="empty">No shift has closed in this period yet.</p> : (
          <div className="table-scroll">
            <table className="atable">
              <thead><tr><th>Day</th><th>Restaurant</th><th className="opt">Closed by</th><th className="n opt">Sales</th><th className="n opt">Expected cash</th><th className="n opt">Counted</th><th className="n">Difference</th><th>Explanation</th></tr></thead>
              <tbody>{d.shifts.map((s) => (
                <tr key={`${s.slug}${s.d}${s.closedAt}`}>
                  <td>{dayLabel(s.d)}</td><td><OutletName slug={s.slug} /></td><td className="opt">{s.closedBy}</td><td className="n opt">{s.salesCount}</td>
                  <td className="n opt">{formatINR(s.expected)}</td><td className="n opt">{formatINR(s.counted)}</td>
                  <td className={`n ${s.variance < 0 ? 'neg' : s.variance > 0 ? 'pos' : ''}`}>{s.variance === 0 ? 'Matched' : formatSignedINR(s.variance)}</td>
                  <td>{s.explanation || '–'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {list('Refunds', `${d.range.label} · every refund needs a manager`, ex.refunds, 'No refunds in this period.')}
      {list('Voids', `${d.range.label} · orders cancelled before payment`, ex.voids, 'No voided orders in this period.')}
      {list('Discounts', `${d.range.label} · approved by a manager`, ex.discounts, 'No discounts in this period.')}
      <section className="acard span-6" aria-labelledby="issues-title">
        <header className="acard-head"><div><h2 id="issues-title">Open payment issues</h2><p className="acard-sub">UPI attempts that ended in cash. Before closing, check the merchant app that no UPI arrived for these orders.</p></div></header>
        {ex.issues.length === 0 ? <p className="empty ok"><Icon name="check" size={18} />None open.</p> : (
          <table className="atable"><thead><tr><th>When</th><th>Restaurant</th><th>What happened</th><th className="n">Amount</th></tr></thead>
            <tbody>{ex.issues.map((i, k) => <tr key={k}><td className="nowrap">{when(i.at)}</td><td><OutletName slug={i.slug} /></td><td>{ISSUE_LABEL[i.kind] ?? i.message.split('. ')[0]}</td><td className="n">{formatINR(i.amount)}</td></tr>)}</tbody></table>
        )}
      </section>
    </div>
  );
}
