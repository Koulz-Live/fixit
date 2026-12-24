import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { shares } from "./impact";

// Small SVG charts for the impact page: columns, lines and bars. They draw at the width they are given,
// show exact values on hover, tap or keyboard focus, and each can be read as a table instead.

export type Series = { key: string; name: string; color: string; dashed?: boolean };
export type Point = { key: string; label: string; short: string; current?: boolean; values: Record<string, number | null> };
type Reference = { value: number; label: string };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [width, setWidth] = useState(520);
  useEffect(() => {
    const node = ref.current; if (!node) return;
    const measure = () => setWidth(Math.max(220, node.clientWidth)); measure();
    const observer = new ResizeObserver(measure); observer.observe(node); return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function ticks(max: number, count = 4) {
  if (max <= 0) return [0, 1];
  const rough = max / count, power = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough && (n >= 1 || max < 1)) ?? power * 10;
  const size = max >= 1 ? Math.max(1, step) : step, list: number[] = []; for (let v = 0; v < max + size * 0.999; v += size) list.push(v); return list;
}

// A chart card: title, the question it answers, legend, chart, note, and a switch to the same numbers as a table.
export function ChartCard({ title, lead, tag, series, note, table, wide, children }: { title: string; lead?: ReactNode; tag?: string; series?: Series[]; note?: ReactNode; table?: { head: string[]; rows: string[][] }; wide?: boolean; children: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return <section className={`ops-card ch-card${wide ? " wide" : ""}`}>
    <header><div><h2>{title}</h2>{lead && <p>{lead}</p>}</div><div className="ch-tools">{tag && <i className="im-sample">{tag}</i>}{table && <button type="button" className="ops-link" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? "Chart" : "Table"}</button>}</div></header>
    {asTable && table ? <div className="ch-scroll"><table className="ch-table"><thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, n) => n ? <td key={n}>{cell}</td> : <th key={n} scope="row">{cell}</th>)}</tr>)}</tbody></table></div>
      : <>{series && series.length > 1 && <Legend series={series} />}{children}</>}
    {note && <p className="ch-note">{note}</p>}
  </section>;
}

export function Legend({ series }: { series: Series[] }) {
  return <ul className="ch-legend">{series.map((s) => <li key={s.key}><i className={s.dashed ? "dashed" : ""} style={{ background: s.dashed ? undefined : s.color, borderColor: s.color }} />{s.name}</li>)}</ul>;
}

export const NoData = ({ children }: { children: ReactNode }) => <div className="ch-empty">{children}</div>;

function Tip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: { name: string; value: string; color?: string }[] }) {
  return <div className="ch-tip" style={{ left: Math.min(Math.max(x, 84), width - 84), top: y }} role="status"><b>{title}</b>{rows.map((r) => <span key={r.name}>{r.color && <i style={{ background: r.color }} />}<strong>{r.value}</strong> {r.name}</span>)}</div>;
}

type PlotProps = { points: Point[]; series: Series[]; format: (n: number) => string; axis?: (n: number) => string; max?: number; reference?: Reference; height?: number; label: string; onPick?: (key: string) => void };

function useFrame({ points, height = 220, max, axis, format, reference }: PlotProps, top: number) {
  const [ref, width] = useWidth(), marks = ticks(Math.max(max ?? top, reference?.value ?? 0, 0)), ceiling = max ?? marks.at(-1)!, shown = marks.filter((t) => t <= ceiling), text = axis ?? format;
  const left = Math.max(30, ...shown.map((t) => text(t).length * 6.4 + 10)), bottom = 26, plot = { left, right: width - 8, top: 18, base: height - bottom }, band = (plot.right - plot.left) / Math.max(1, points.length);
  const y = (v: number) => plot.base - (Math.min(v, ceiling) / ceiling) * (plot.base - plot.top), x = (i: number) => plot.left + band * (i + 0.5);
  const every = Math.ceil((Math.max(...points.map((p) => p.short.length), 1) * 6.6 + 8) / band);
  const grid = <>{shown.map((t) => <g key={t}><path d={`M${plot.left} ${y(t)}H${plot.right}`} className={t ? "ch-grid" : "ch-base"} /><text x={plot.left - 7} y={y(t) + 4} textAnchor="end">{text(t)}</text></g>)}
    {points.map((p, i) => (points.length - 1 - i) % every === 0 && <text key={p.key} x={x(i)} y={height - 7} textAnchor="middle" className={p.current ? "now" : ""}>{p.short}</text>)}</>;
  const line = reference && <g><path d={`M${plot.left} ${y(reference.value)}H${plot.right}`} className="ch-ref" /><text x={plot.right} y={y(reference.value) + 15} textAnchor="end" className="ch-ref-text">{reference.label}</text></g>;
  return { ref, width, height, plot, band, x, y, grid, line };
}

function Hits({ points, plot, band, active, setActive, onPick, describe }: { points: Point[]; plot: { left: number; top: number; base: number }; band: number; active: number | null; setActive: (i: number | null) => void; onPick?: (key: string) => void; describe: (p: Point) => string }) {
  return <>{points.map((p, i) => <rect key={p.key} x={plot.left + band * i} y={plot.top - 14} width={band} height={plot.base - plot.top + 38} className={`ch-hit${active === i ? " on" : ""}`} tabIndex={0} role={onPick ? "button" : "img"} aria-label={describe(p)}
    onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => { setActive(i); onPick?.(p.key); }} onKeyDown={(e) => { if (onPick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onPick(p.key); } }} />)}</>;
}

const rounded = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, w / 2, h); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`; };

// Columns, stacked in series order from the baseline up. The period being looked at is full strength, the rest are lighter.
export function Columns(props: PlotProps & { total?: boolean }) {
  const { points, series, format, label, onPick, total } = props, [active, setActive] = useState<number | null>(null);
  const sums = points.map((p) => series.reduce((n, s) => n + (p.values[s.key] ?? 0), 0)), f = useFrame(props, Math.max(...sums, 0)), w = Math.min(24, f.band * 0.62), focus = points.some((p) => p.current);
  const rows = (p: Point) => [...series.map((s) => ({ name: s.name, value: p.values[s.key] === null ? "not recorded" : format(p.values[s.key] ?? 0), color: s.color })), ...(series.length > 1 && total !== false ? [{ name: "in total", value: format(series.reduce((n, s) => n + (p.values[s.key] ?? 0), 0)) }] : [])];
  return <div className="ch-plot" ref={f.ref}><svg width={f.width} height={f.height} role="group" aria-label={label}>{f.grid}
    {points.map((p, i) => { let at = f.plot.base; const drawn = series.filter((s) => (p.values[s.key] ?? 0) > 0); return <g key={p.key} opacity={focus && !p.current ? 0.55 : 1}>{drawn.map((s, n) => { const h = f.plot.base - f.y(p.values[s.key]!), gap = n ? 2 : 0; at -= h; const tall = Math.max(1, h - gap); return n === drawn.length - 1 ? <path key={s.key} d={rounded(f.x(i) - w / 2, at, w, tall)} fill={s.color} /> : <rect key={s.key} x={f.x(i) - w / 2} y={at} width={w} height={tall} fill={s.color} />; })}{(p.current || active === i) && sums[i] > 0 && <text x={f.x(i)} y={at - 6} textAnchor="middle" className="ch-value">{(props.axis ?? format)(sums[i])}</text>}</g>; })}
    {f.line}<Hits {...f} points={points} active={active} setActive={setActive} onPick={onPick} describe={(p) => `${p.label}: ${rows(p).map((r) => `${r.value} ${r.name}`).join(", ")}`} /></svg>
    {active !== null && points[active] && <Tip x={f.x(active)} y={f.plot.top} width={f.width} title={points[active].label} rows={rows(points[active])} />}</div>;
}

// Lines share one scale. Gaps in the record are gaps in the line.
export function Lines(props: PlotProps) {
  const { points, series, format, label, onPick } = props, [active, setActive] = useState<number | null>(null);
  const f = useFrame(props, Math.max(...points.flatMap((p) => series.map((s) => p.values[s.key] ?? 0)), 0));
  const path = (key: string) => { let d = "", pen = false; points.forEach((p, i) => { const v = p.values[key]; if (v === null || v === undefined) { pen = false; return; } d += `${pen ? "L" : "M"}${f.x(i).toFixed(1)} ${f.y(v).toFixed(1)}`; pen = true; }); return d; };
  const rows = (p: Point) => [...series.map((s) => ({ name: s.name, value: p.values[s.key] === null || p.values[s.key] === undefined ? "none" : format(p.values[s.key]!), color: s.color })), ...(props.reference ? [{ name: props.reference.label, value: format(props.reference.value) }] : [])];
  return <div className="ch-plot" ref={f.ref}><svg width={f.width} height={f.height} role="group" aria-label={label}>{f.grid}{f.line}
    {active !== null && <path d={`M${f.x(active)} ${f.plot.top}V${f.plot.base}`} className="ch-cross" />}
    {series.map((s) => { const last = points.reduce((n, p, i) => p.values[s.key] !== null && p.values[s.key] !== undefined ? i : n, -1), mark = points.findIndex((p) => p.current && p.values[s.key] !== null && p.values[s.key] !== undefined), end = mark >= 0 ? mark : last, falling = end > 0 && (points[end - 1].values[s.key] ?? 0) > points[end].values[s.key]! && f.y(points[end].values[s.key]!) < f.plot.base - 24; return <g key={s.key}><path d={path(s.key)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? "2 5" : undefined} />
      {points.map((p, i) => p.values[s.key] !== null && p.values[s.key] !== undefined && (i === end || i === active) && <circle key={p.key} cx={f.x(i)} cy={f.y(p.values[s.key]!)} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />)}
      {end >= 0 && series.length < 3 && <text x={Math.min(f.x(end), f.plot.right - 14)} y={f.y(points[end].values[s.key]!) + (falling ? 20 : -10)} textAnchor="middle" className="ch-value">{(props.axis ?? format)(points[end].values[s.key]!)}</text>}</g>; })}
    <Hits {...f} points={points} active={active} setActive={setActive} onPick={onPick} describe={(p) => `${p.label}: ${rows(p).map((r) => `${r.name} ${r.value}`).join(", ")}`} /></svg>
    {active !== null && points[active] && <Tip x={f.x(active)} y={f.plot.top} width={f.width} title={points[active].label} rows={rows(points[active])} />}</div>;
}

// Recorded results as solid columns, with the plan for each year as an outlined marker across it.
export function AgainstPlan({ rows, format, label }: { rows: { key: string; short: string; actual: number | null; plan: number | null; unfinished?: boolean }[]; format: (n: number) => string; label: string }) {
  const [active, setActive] = useState<number | null>(null), id = useId().replace(/:/g, "");
  const points: Point[] = rows.map((r) => ({ key: r.key, label: r.short, short: r.short, values: {} })), f = useFrame({ points, series: [], format, label, max: 100 }, 100), w = Math.min(24, f.band * 0.4), wide = Math.min(56, f.band * 0.8);
  return <div className="ch-plot" ref={f.ref}><svg width={f.width} height={f.height} role="group" aria-label={label}><defs><pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V6" stroke="#8a8378" strokeWidth="1.6" /></pattern></defs>{f.grid}
    {rows.map((r, i) => <g key={r.key}>{r.plan !== null && r.actual === null && <path d={rounded(f.x(i) - w / 2, f.y(r.plan), w, f.plot.base - f.y(r.plan))} fill={`url(#${id})`} stroke="#8a8378" strokeDasharray="4 3" />}
      {r.actual !== null && <><path d={rounded(f.x(i) - w / 2, f.y(r.actual), w, Math.max(1, f.plot.base - f.y(r.actual)))} fill="#4b7f2f" /><text x={f.x(i)} y={f.y(r.actual) + 16} textAnchor="middle" className="ch-inside">{Math.round(r.actual)}</text></>}
      {r.plan !== null && <><path d={`M${f.x(i) - wide / 2} ${f.y(r.plan)}H${f.x(i) + wide / 2}`} className="ch-ref" /><text x={f.x(i)} y={f.y(r.plan) - 6} textAnchor="middle" className="ch-ref-text">Plan {r.plan}%</text></>}</g>)}
    <Hits {...f} points={points} active={active} setActive={setActive} describe={(p) => { const r = rows.find((x) => x.key === p.key)!; return `${r.short}: recorded ${r.actual === null ? "nothing yet" : format(r.actual)}, plan ${r.plan === null ? "none" : format(r.plan)}`; }} /></svg>
    {active !== null && <Tip x={f.x(active)} y={f.plot.top} width={f.width} title={rows[active].short} rows={[{ name: `recorded${rows[active].unfinished ? " so far" : ""}`, value: rows[active].actual === null ? "Nothing" : format(rows[active].actual!), color: "#4b7f2f" }, ...(rows[active].plan !== null ? [{ name: "planned", value: format(rows[active].plan!) }] : [])]} />}</div>;
}

// Horizontal bars for the chosen period, with the comparison period as a thinner bar underneath.
export function PairedBars({ rows, format, now, before }: { rows: { label: string; value: number; before: number | null }[]; format: (n: number) => string; now: string; before: string }) {
  const top = Math.max(1, ...rows.flatMap((r) => [r.value, r.before ?? 0]));
  return <ul className="ch-bars">{rows.map((r) => <li key={r.label} tabIndex={0} title={`${r.label}: ${format(r.value)} in ${now}${r.before === null ? "" : `, ${format(r.before)} in ${before}`}`}><span>{r.label}</span><div><i style={{ width: `${(r.value / top) * 100}%` }} />{r.before !== null && <i className="before" style={{ width: `${(r.before / top) * 100}%` }} />}</div><b>{format(r.value)}{r.before !== null && <small>{format(r.before)}</small>}</b></li>)}</ul>;
}

// One bar split into shares that add up to 100%.
export function ShareBar({ title, parts }: { title: string; parts: { name: string; value: number; color: string }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0), percents = shares(parts.map((p) => p.value));
  return <div className="ch-share"><span>{title}</span>{total ? <><div>{parts.map((p, i) => { const share = percents[i]; return p.value > 0 && <i key={p.name} style={{ flexGrow: p.value, background: p.color }} title={`${p.name}: ${share}%`}>{share >= 9 ? `${share}%` : ""}</i>; })}</div></> : <em>No spend recorded</em>}</div>;
}
