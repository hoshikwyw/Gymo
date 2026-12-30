import { useId, useState, type KeyboardEvent } from 'react';

type Props = {
  values: number[];
  /** Name of each bar, used in the readout and the table ("16 Dec", "18:00"). */
  names: string[];
  /** Which bars get a label under the axis (every few, so they fit). */
  showTick: (index: number) => boolean;
  /** Short axis label for a bar ("16", "18"). */
  tick: (index: number) => string;
  /** The readout for one bar: "16 Dec · 5 visits". */
  describe: (index: number) => string;
  /** Text when nothing is selected. */
  hint: string;
  title: string;
  /** Header of the first column of the screen-reader table. */
  nameHeader: string;
  valueHeader: string;
  /** Short number for the gridlines and the tallest bar ("250k"). Default: 250,000. */
  short?: (value: number) => string;
  /** Number in the screen-reader table ("250,000 Ks"). Default: 250000. */
  full?: (value: number) => string;
  /** Room for the gridline numbers on the left, in chart units. */
  left?: number;
  /** A bar to pick out (the hour it is now): the others are drawn lighter, and a line with `markLabel` shows where it is. */
  mark?: number;
  markLabel?: string;
};

const W = 340;
const H = 150;
const BOTTOM = 20;
const TOP = 16;
const MAX_BAR = 24;
const GAP = 2;

/** 1, 2 or 5 × 10ⁿ at or above `n`, so the top gridline is a round number. */
const niceMax = (n: number) => {
  if (n <= 4) return Math.max(n, 1) <= 2 ? 2 : 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= n)!;
};

/**
 * Single-series column chart in plain SVG. Tap (or arrow keys) shows one bar's number in the
 * readout line above the chart; the tallest bar carries the only direct label. A hidden table
 * gives screen readers every value.
 */
export default function BarChart({
  values, names, showTick, tick, describe, hint, title, nameHeader, valueHeader,
  short = (v) => v.toLocaleString('en-US'), full = String, left: LEFT = 26, mark, markLabel,
}: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const tableId = useId();
  const n = values.length;
  const max = Math.max(0, ...values);
  const top = niceMax(max);
  const plotW = W - LEFT;
  const plotH = H - TOP - BOTTOM;
  const band = plotW / n;
  const barW = Math.min(MAX_BAR, band - GAP);
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const peak = max > 0 ? values.indexOf(max) : -1;

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : -1;
    setSel((s) => (s === null ? (step > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, s + step))));
  };

  return (
    <figure className="bar-chart">
      <p className="chart-readout" aria-live="polite">{sel === null ? hint : describe(sel)}</p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={title}
        aria-describedby={tableId}
        tabIndex={0}
        onKeyDown={onKey}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}
      >
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} className="chart-grid" />
            <text x={LEFT - 6} y={y(v) + 4} className="chart-axis" textAnchor="end">{short(v)}</text>
          </g>
        ))}
        {mark !== undefined && (
          <g aria-hidden="true">
            <line x1={LEFT + band * mark + band / 2} x2={LEFT + band * mark + band / 2} y1={TOP - 2} y2={TOP + plotH} className="chart-mark" />
            {markLabel && <text x={LEFT + band * mark + band / 2} y={TOP - 5} className="chart-mark-label" textAnchor="middle">{markLabel}</text>}
          </g>
        )}
        {values.map((v, i) => {
          const cx = LEFT + band * i + band / 2;
          const h = (v / top) * plotH;
          const r = Math.min(4, h, barW / 2);
          const x = cx - barW / 2;
          const yb = TOP + plotH;
          return (
            <g key={i}>
              {v > 0 && (
                <path
                  className={`chart-bar${sel === i ? ' on' : ''}${sel !== null && sel !== i ? ' dim' : ''}${mark !== undefined && sel === null && mark !== i ? ' faint' : ''}`}
                  d={`M${x},${yb} V${yb - h + r} Q${x},${yb - h} ${x + r},${yb - h} H${x + barW - r} Q${x + barW},${yb - h} ${x + barW},${yb - h + r} V${yb} Z`}
                />
              )}
              {i === peak && sel === null && (
                <text x={cx} y={yb - h - 4} className="chart-value" textAnchor="middle">{short(v)}</text>
              )}
              {showTick(i) && (
                <text x={cx} y={H - 5} className="chart-axis" textAnchor="middle">{tick(i)}</text>
              )}
              {/* The whole column is the target, much bigger than a thin bar. */}
              <rect
                x={LEFT + band * i}
                y={TOP}
                width={band}
                height={plotH + BOTTOM}
                fill="transparent"
                onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(i)}
                onClick={() => setSel(sel === i ? null : i)}
              />
            </g>
          );
        })}
      </svg>
      <table id={tableId} className="visually-hidden">
        <caption>{title}</caption>
        <thead>
          <tr><th scope="col">{nameHeader}</th><th scope="col">{valueHeader}</th></tr>
        </thead>
        <tbody>
          {values.map((v, i) => (
            <tr key={i}><th scope="row">{names[i]}</th><td>{full(v)}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
