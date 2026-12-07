'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';

/*
 * Single-series SVG charts following the dataviz method:
 * one series each (title names it, so no legend), thin marks, 4px rounded data
 * ends anchored to the baseline, 2px lines, >=8px markers, recessive grid,
 * hover tooltip on every mark with a hit area larger than the mark, and a
 * table view. Text uses ink tokens; only marks use the series color.
 */

export interface Datum {
  label: string;
  value: number;
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** "Nice" axis ticks from 0 to >= max. */
function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(Number(v.toFixed(6)));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function ChartFrame({
  title,
  subtitle,
  data,
  format,
  valueLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  data: Datum[];
  format: (v: number) => string;
  valueLabel: string;
  children: React.ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="panel p-5" aria-label={title}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-2xs text-ink-3">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-3xs font-medium text-ink-3 transition-colors hover:text-ink"
          aria-pressed={showTable}
        >
          {showTable ? <BarChart3 className="h-3 w-3" aria-hidden="true" /> : <Table2 className="h-3 w-3" aria-hidden="true" />}
          {showTable ? 'Chart' : 'Table'}
        </button>
      </div>
      {showTable ? (
        <table className="w-full text-left gov-table">
          <thead>
            <tr>
              <th>Period</th>
              <th className="text-right">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <td className="font-mono text-xs">{d.label}</td>
                <td className="text-right font-mono text-xs">{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        children
      )}
    </section>
  );
}

function Tooltip({ x, y, label, value, width }: { x: number; y: number; label: string; value: string; width: number }) {
  const left = Math.min(Math.max(x, 70), width - 70);
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 shadow-panel backdrop-blur"
      style={{ left, top: y - 10 }}
      role="status"
    >
      <div className="font-mono text-3xs text-ink-3">{label}</div>
      <div className="font-mono text-xs font-semibold text-ink">{value}</div>
    </div>
  );
}

const PAD = { top: 12, right: 8, bottom: 26, left: 44 };
// Lines put a point on the last label, so they need room for half a label on the right.
const LINE_PAD = { ...PAD, right: 24 };

export function ColumnChart({
  data,
  height = 220,
  format,
  axisFormat,
  ariaLabel,
}: {
  data: Datum[];
  height?: number;
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(...data.map((d) => d.value), 0));
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = height - PAD.top - PAD.bottom;
  const slot = data.length ? plotW / data.length : 0;
  const barW = Math.max(6, Math.min(36, slot * 0.55));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;

  return (
    <div ref={ref} className="relative w-full" style={{ height }} onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="rgb(var(--grid-line) / 0.12)" strokeDasharray={t === 0 ? undefined : '2 4'} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + slot * i + slot / 2;
            const h = Math.max(0, y(0) - y(d.value));
            const r = Math.min(4, h, barW / 2);
            const x0 = cx - barW / 2;
            const y0 = y(d.value);
            // Rounded data end (top), square at the baseline.
            const path = `M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + barW - r} Q${x0 + barW},${y0} ${x0 + barW},${y0 + r} V${y(0)} Z`;
            const active = hover === i;
            return (
              <g key={d.label}>
                <path d={path} fill="rgb(var(--series-1))" opacity={hover === null || active ? 1 : 0.45} className="transition-opacity" />
                <text x={cx} y={height - 8} textAnchor="middle" className="fill-ink-3 font-mono text-[10px]">
                  {d.label}
                </text>
                {/* Hit area: the whole column slot */}
                <rect
                  x={PAD.left + slot * i}
                  y={PAD.top}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${d.label}: ${format(d.value)}`}
                />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <Tooltip
          x={PAD.left + slot * hover + slot / 2}
          y={y(data[hover].value)}
          label={data[hover].label}
          value={format(data[hover].value)}
          width={width}
        />
      )}
    </div>
  );
}

export function LineChart({
  data,
  height = 220,
  format,
  axisFormat,
  ariaLabel,
  yMax,
}: {
  data: Datum[];
  height?: number;
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  ariaLabel: string;
  yMax?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(yMax ?? Math.max(...data.map((d) => d.value), 0));
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(0, width - LINE_PAD.left - LINE_PAD.right);
  const plotH = height - LINE_PAD.top - LINE_PAD.bottom;
  const step = data.length > 1 ? plotW / (data.length - 1) : 0;
  const x = (i: number) => LINE_PAD.left + (data.length > 1 ? step * i : plotW / 2);
  const y = (v: number) => LINE_PAD.top + plotH - (v / top) * plotH;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ');
  const area = data.length ? `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z` : '';
  const gradId = 'line-area-grad';

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!data.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - LINE_PAD.left;
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(px / (step || 1)))));
  };

  return (
    <div ref={ref} className="relative w-full" style={{ height }} onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} onMouseMove={onMove}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--series-1))" stopOpacity="0.22" />
              <stop offset="100%" stopColor="rgb(var(--series-1))" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={LINE_PAD.left} x2={width - LINE_PAD.right} y1={y(t)} y2={y(t)} stroke="rgb(var(--grid-line) / 0.12)" strokeDasharray={t === 0 ? undefined : '2 4'} />
              <text x={LINE_PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          <path d={area} fill={`url(#${gradId})`} />
          <path d={line} fill="none" stroke="rgb(var(--series-1))" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={LINE_PAD.top} y2={y(0)} stroke="rgb(var(--ink-3))" strokeOpacity={0.5} strokeDasharray="3 3" />
          )}
          {data.map((d, i) => (
            <g key={d.label}>
              <circle
                cx={x(i)}
                cy={y(d.value)}
                r={hover === i ? 5.5 : 4}
                fill="rgb(var(--series-1))"
                stroke="rgb(var(--surface))"
                strokeWidth={2}
                className="transition-all"
              />
              <text x={x(i)} y={height - 8} textAnchor="middle" className="fill-ink-3 font-mono text-[10px]">
                {d.label}
              </text>
            </g>
          ))}
          {/* Last value labelled directly; the rest are on hover. */}
          {data.length > 0 && hover === null && (
            <text x={x(data.length - 1)} y={y(data[data.length - 1].value) - 12} textAnchor="end" className="fill-ink font-mono text-[11px] font-semibold">
              {format(data[data.length - 1].value)}
            </text>
          )}
        </svg>
      )}
      {hover !== null && data[hover] && (
        <Tooltip x={x(hover)} y={y(data[hover].value)} label={data[hover].label} value={format(data[hover].value)} width={width} />
      )}
    </div>
  );
}
