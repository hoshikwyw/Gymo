import { useRef, useState } from 'react';
import { formatDate, formatDayMonth } from '../lib/dates';

interface Point {
  date: string; // ISO
  value: number;
}

const W = 340;
const H = 180;
const PAD = { top: 16, right: 52, bottom: 24, left: 34 };
const INK_2 = 'var(--ios-label-2)'; // secondary text
const GRID = 'var(--chart-grid)';
const LINE = 'var(--gymo-orange)'; // 3:1 on the white and the dark card
const SURFACE = 'var(--ios-card)';

/** Rounds the y-range out to clean ticks (step 1, 2 or 5 kg) with a few ticks. */
function niceTicks(min: number, max: number) {
  const span = Math.max(max - min, 1);
  const step = [1, 2, 5, 10].find((s) => span / s <= 4) ?? 10;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Number(v.toFixed(1)));
  return { lo, hi, ticks };
}

/**
 * Single-series weight line with an optional dashed goal line.
 * Tap or drag on the chart: a crosshair snaps to the nearest weigh-in and shows its value.
 * The weigh-in list under the chart is the table view, so no value is hover-only.
 */
export default function WeightChart({
  points, goal, goalLabel, unit, lang,
}: { points: Point[]; goal?: number; goalLabel: string; unit: string; lang: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);

  if (points.length === 0) return null;

  const values = points.map((p) => p.value);
  const { lo, hi, ticks } = niceTicks(Math.min(...values, goal ?? Infinity), Math.max(...values, goal ?? -Infinity));
  const times = points.map((p) => new Date(p.date).getTime());
  const t0 = times[0];
  const t1 = times[times.length - 1];
  // Room for the labels at the line's end; the Burmese words are longer.
  const plotW = W - PAD.left - (lang === 'my' ? 74 : PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * plotH;

  const xs = times.map(x);
  const ys = values.map(y);
  const line = xs.map((px, i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  const area = `${line} L${xs[xs.length - 1].toFixed(1)},${PAD.top + plotH} L${xs[0].toFixed(1)},${PAD.top + plotH} Z`;
  const last = points.length - 1;

  const pick = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    xs.forEach((px, i) => {
      if (Math.abs(px - sx) < Math.abs(xs[best] - sx)) best = i;
    });
    setActive(best);
  };

  const shortDate = (iso: string) =>
    formatDayMonth(new Date(iso), lang);

  const tip = active !== null ? { px: xs[active], py: ys[active], p: points[active] } : null;
  const tipW = 104;
  const tipX = tip ? Math.min(Math.max(tip.px - tipW / 2, 2), W - tipW - 2) : 0;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={`${values[0]} → ${values[last]} ${unit}`}
      style={{ display: 'block', touchAction: 'pan-y', userSelect: 'none' }}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerLeave={() => setActive(null)}
    >
      {/* Gridlines and y ticks: hairline, solid, recessive */}
      {ticks.map((tv) => (
        <g key={tv}>
          <line x1={PAD.left} x2={PAD.left + plotW} y1={y(tv)} y2={y(tv)} stroke={GRID} strokeWidth={1} />
          <text x={PAD.left - 6} y={y(tv)} dy="0.32em" textAnchor="end" fontSize={12} fill={INK_2}>
            {tv}
          </text>
        </g>
      ))}

      {/* X labels: first and last weigh-in */}
      <text x={xs[0]} y={H - 6} fontSize={12} fill={INK_2} textAnchor={points.length > 1 ? 'start' : 'middle'}>
        {shortDate(points[0].date)}
      </text>
      {points.length > 1 && (
        <text x={xs[last]} y={H - 6} fontSize={12} fill={INK_2} textAnchor="end">
          {shortDate(points[last].date)}
        </text>
      )}

      {/* Goal reference line: 1.5px dashed, secondary ink, named with its number */}
      {goal !== undefined && (
        <g>
          <line x1={PAD.left} x2={PAD.left + plotW} y1={y(goal)} y2={y(goal)} stroke={INK_2} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={PAD.left + plotW + 4} y={y(goal)} dy="0.32em" fontSize={12} fill={INK_2}>
            {goalLabel} {goal}
          </text>
        </g>
      )}

      {/* Data: 10% wash + 2px line */}
      <path d={area} fill={LINE} opacity={0.1} />
      <path d={line} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

      {/* End dot with surface ring + direct label of the current value */}
      <circle cx={xs[last]} cy={ys[last]} r={4} fill={LINE} stroke={SURFACE} strokeWidth={2} />
      {active === null && (
        <text x={xs[last] + 8} y={ys[last]} dy="0.32em" fontSize={12} fontWeight={700} fill="var(--gymo-ink)">
          {values[last]} {unit}
        </text>
      )}

      {/* Crosshair + tooltip */}
      {tip && (
        <g pointerEvents="none">
          <line x1={tip.px} x2={tip.px} y1={PAD.top} y2={PAD.top + plotH} stroke={INK_2} strokeWidth={1} />
          <circle cx={tip.px} cy={tip.py} r={4} fill={LINE} stroke={SURFACE} strokeWidth={2} />
          <g transform={`translate(${tipX}, 0)`}>
            <rect width={tipW} height={36} rx={8} fill="var(--chart-tip)" />
            <text x={10} y={15} fontSize={13} fontWeight={700} fill="#fff">
              {tip.p.value} {unit}
            </text>
            <text x={10} y={29} fontSize={10.5} fill="#c9cad1">
              {formatDate(tip.p.date, lang)}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
