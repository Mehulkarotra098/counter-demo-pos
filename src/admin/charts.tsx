'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Hand-built SVG charts for the owner dashboard, to the house rules:
 * - thin marks: columns at most 24 px wide with a 4 px rounded top and a square base; 2 px lines;
 * - a 2 px surface gap between stacked segments; hairline solid gridlines; one y axis;
 * - a legend whenever there are two or more series; values in text inks, never in the series colour;
 * - every mark answers on hover and keyboard focus with one tooltip listing every series;
 * - every chart can be switched to a table (ChartCard), so nothing is only visible as colour or position.
 */

export interface Series { key: string; label: string; color: string }
const GRID = '#E6E9EF';
export const COMPARE = '#8A94A6';

/** Width of the element, kept current as the layout changes. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** A rounded number just above `max`, so the top gridline is a clean value. */
function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}

/** Column with a 4 px rounded data end and a square base. */
function colPath(x: number, y: number, w: number, h: number, round: boolean) {
  if (h <= 0) return '';
  const r = round ? Math.min(4, w / 2, h) : 0;
  return `M${x},${y + h}V${y + r}${r ? `Q${x},${y} ${x + r},${y}` : ''}H${x + w - r}${r ? `Q${x + w},${y} ${x + w},${y + r}` : ''}V${y + h}Z`;
}

interface TipState { x: number; y: number; title: string; rows: { key: string; color?: string; dash?: boolean; label: string; value: string; strong?: boolean }[] }

function Tooltip({ tip, width }: { tip: TipState | null; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(8, tip.x + 14), Math.max(8, width - 230));
  return (
    <div className="viz-tip" style={{ left, top: Math.max(0, tip.y - 12) }} role="status">
      <div className="viz-tip-title">{tip.title}</div>
      {tip.rows.map((r) => (
        <div key={r.key} className={`viz-tip-row${r.strong ? ' strong' : ''}`}>
          {r.color ? <span className="key" style={{ background: r.dash ? 'transparent' : r.color, borderTop: r.dash ? `2px dashed ${r.color}` : undefined }} aria-hidden="true" /> : <span className="key none" aria-hidden="true" />}
          <b>{r.value}</b><span>{r.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ series }: { series: (Series & { dash?: boolean })[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="viz-legend" aria-label="Legend">
      {series.map((s) => (
        <li key={s.key}><span className="key" style={s.dash ? { background: 'transparent', borderTop: `2px dashed ${s.color}`, height: 0 } : { background: s.color }} aria-hidden="true" />{s.label}</li>
      ))}
    </ul>
  );
}

/**
 * Columns over a category axis (days or hours), stacked by series in the given (validated) order, with an
 * optional comparison drawn as a thin dashed line (same unit, same axis).
 */
export function Columns({ labels, tipLabels, series, value, format, height = 240, compare, compareLabel, showEvery, describe }: {
  labels: string[];
  tipLabels?: string[];
  series: Series[];
  value: (i: number, key: string) => number;
  format: (v: number) => string;
  height?: number;
  compare?: (number | null)[];
  compareLabel?: string;
  showEvery?: number;
  describe: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<TipState | null>(null);
  const n = labels.length;
  const pad = { l: 52, r: 8, t: 8, b: 26 };
  const plotW = Math.max(0, width - pad.l - pad.r);
  const plotH = height - pad.t - pad.b;
  const totals = labels.map((_, i) => series.reduce((a, s) => a + value(i, s.key), 0));
  const max = niceMax(Math.max(...totals, ...(compare ?? []).map((v) => v ?? 0), 1));
  const band = n ? plotW / n : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const every = Math.max(showEvery ?? 1, Math.ceil(n / Math.max(1, Math.floor(plotW / 56))));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  const show = (i: number, el: Element | null) => {
    const box = el?.getBoundingClientRect();
    const host = ref.current?.getBoundingClientRect();
    const x = box && host ? box.left - host.left + box.width / 2 : pad.l + band * i;
    const rows: TipState['rows'] = [];
    if (series.length > 1) rows.push({ key: '_t', label: 'Total', value: format(totals[i]!), strong: true });
    for (const s of [...series].reverse()) rows.push({ key: s.key, color: s.color, label: s.label, value: format(value(i, s.key)) });
    if (compare && compare[i] != null) rows.push({ key: '_c', color: COMPARE, dash: true, label: compareLabel ?? 'Comparison', value: format(compare[i]!) });
    setTip({ x, y: y(totals[i]!) , title: (tipLabels ?? labels)[i]!, rows });
  };

  const comparePts = compare?.map((v, i) => (v == null ? null : `${pad.l + band * i + band / 2},${y(v)}`));
  const compareSegs: string[] = [];
  if (comparePts) {
    let cur: string[] = [];
    for (const p of comparePts) { if (p) cur.push(p); else { if (cur.length > 1) compareSegs.push(cur.join(' ')); cur = []; } }
    if (cur.length > 1) compareSegs.push(cur.join(' '));
  }

  return (
    <div className="viz" ref={ref} onPointerLeave={() => setTip(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={describe}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="viz-axis">{format(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => {
            const cx = pad.l + band * i + band / 2;
            let base = y(0);
            const segs = series.map((s) => ({ s, v: value(i, s.key) })).filter((x) => x.v > 0);
            return (
              <g key={i}>
                {segs.map(({ s, v }, j) => {
                  const h = (v / max) * plotH;
                  const top = base - h;
                  const gap = j > 0 ? 2 : 0;
                  const d = colPath(cx - barW / 2, top, barW, Math.max(0, h - gap), j === segs.length - 1);
                  base = top;
                  return d ? <path key={s.key} d={d} fill={s.color} /> : null;
                })}
                {i % every === 0 && <text x={cx} y={height - 8} textAnchor="middle" className="viz-axis">{l}</text>}
              </g>
            );
          })}
          {compareSegs.map((pts, k) => <polyline key={k} points={pts} fill="none" stroke={COMPARE} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />)}
          {labels.map((_, i) => (
            <rect
              key={`hit${i}`} x={pad.l + band * i} y={pad.t} width={band} height={plotH} fill="transparent" tabIndex={0} role="img"
              aria-label={`${(tipLabels ?? labels)[i]}: ${format(totals[i]!)}${compare && compare[i] != null ? `, ${compareLabel ?? 'comparison'} ${format(compare[i]!)}` : ''}`}
              onPointerEnter={(e) => show(i, e.currentTarget)} onFocus={(e) => show(i, e.currentTarget)} onBlur={() => setTip(null)}
              className="viz-hit"
            />
          ))}
        </svg>
      )}
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

/** A small trend line for a table row: de-emphasised, with the latest point in the row's colour. */
export function Sparkline({ values, color, width = 96, height = 28, label }: { values: number[]; color: string; width?: number; height?: number; label: string }) {
  if (values.length < 2) return <span className="spark-none" aria-hidden="true" />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 8);
  const y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * (height - 6);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const last = values.length - 1;
  return (
    <svg width={width} height={height} role="img" aria-label={label} className="spark">
      <polyline points={pts} fill="none" stroke={COMPARE} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last]!)} r={4} fill={color} stroke="#fff" strokeWidth={2} />
    </svg>
  );
}

/** One whole split into parts (tall segmented bar): share printed inside each part wide enough to hold it. */
export function SegmentedBar({ parts, format, label }: { parts: { key: string; label: string; value: number; color: string; ink?: string }[]; format: (v: number) => string; label: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const id = useId();
  return (
    <div className="segbar-wrap">
      <div className="segbar" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${format(p.value)} (${total ? Math.round((p.value / total) * 100) : 0}%)`).join(', ')}`} aria-describedby={id}>
        {parts.filter((p) => p.value > 0).map((p) => {
          const share = total ? p.value / total : 0;
          return (
            <div key={p.key} className="segbar-part" style={{ flexGrow: share, background: p.color, color: p.ink ?? '#fff' }} title={`${p.label}: ${format(p.value)} (${Math.round(share * 100)}%)`}>
              {share >= 0.12 && <span>{Math.round(share * 100)}%</span>}
            </div>
          );
        })}
      </div>
      <ul className="viz-legend" id={id}>
        {parts.map((p) => <li key={p.key}><span className="key" style={{ background: p.color }} aria-hidden="true" />{p.label} <b>{format(p.value)}</b></li>)}
      </ul>
    </div>
  );
}

/** Ranked horizontal bars (single series): name, bar, value. */
export function BarList({ rows, format, color = '#254AE4', sub }: { rows: { key: string; label: ReactNode; value: number; note?: string }[]; format: (v: number) => string; color?: string; sub?: (r: { value: number; note?: string }) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="barlist">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="bl-top"><span className="bl-name">{r.label}</span><b className="bl-val">{format(r.value)}</b></div>
          <div className="bl-track" aria-hidden="true"><div className="bl-bar" style={{ width: `${(r.value / max) * 100}%`, background: color }} /></div>
          {(sub || r.note) && <div className="bl-sub">{sub ? sub(r) : r.note}</div>}
        </li>
      ))}
    </ol>
  );
}

/** Sequential blue ramp, light (few) to dark (many). */
const RAMP = ['#EEF4FD', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
export function Heatmap({ rows, cols, value, rowLabel, colLabel, describe, unit }: {
  rows: number[]; cols: number[]; value: (r: number, c: number) => number; rowLabel: (r: number) => string; colLabel: (c: number) => string; describe: string; unit: string;
}) {
  const [tip, setTip] = useState<TipState | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const all = rows.flatMap((r) => cols.map((c) => value(r, c)));
  const max = Math.max(...all, 1);
  const step = (v: number) => (v <= 0 ? 0 : Math.min(RAMP.length - 1, 1 + Math.floor((v / max) * (RAMP.length - 1.001))));
  return (
    <div className="viz heat" ref={ref} onPointerLeave={() => setTip(null)} role="img" aria-label={describe}>
      <div className="heat-grid" style={{ gridTemplateColumns: `40px repeat(${cols.length}, minmax(0, 1fr))` }}>
        <span />
        {cols.map((c, i) => <span key={c} className="heat-col">{i % 3 === 0 ? colLabel(c) : ''}</span>)}
        {rows.map((r) => (
          <div key={r} className="heat-row" style={{ display: 'contents' }}>
            <span className="heat-rowlabel">{rowLabel(r)}</span>
            {cols.map((c) => {
              const v = value(r, c);
              return (
                <span
                  key={c} className="heat-cell" style={{ background: RAMP[step(v)] }}
                  onPointerEnter={(e) => {
                    const b = e.currentTarget.getBoundingClientRect();
                    const h = ref.current!.getBoundingClientRect();
                    setTip({ x: b.left - h.left + b.width / 2, y: b.top - h.top, title: `${rowLabel(r)}, ${colLabel(c)}`, rows: [{ key: 'v', label: unit, value: v.toLocaleString('en-IN') }] });
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="heat-scale" aria-hidden="true"><span>Quieter</span>{RAMP.slice(1).map((c) => <i key={c} style={{ background: c }} />)}<span>Busier</span></div>
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

/** A dashboard card holding one chart, with its title, a one-line reading of it, and a table view. */
export function ChartCard({ title, sub, table, children, actions, className = '' }: { title: string; sub?: ReactNode; table?: () => ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section className={`acard ${className}`} aria-labelledby={id}>
      <header className="acard-head">
        <div>
          <h2 id={id}>{title}</h2>
          {sub && <p className="acard-sub">{sub}</p>}
        </div>
        <div className="acard-actions">
          {actions}
          {table && <button className="btn sm ghost" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>{asTable ? 'Show chart' : 'Show as table'}</button>}
        </div>
      </header>
      {asTable && table ? <div className="acard-table">{table()}</div> : children}
    </section>
  );
}

/** Re-renders every `ms` so relative times ("2 min ago") stay true. */
export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}
