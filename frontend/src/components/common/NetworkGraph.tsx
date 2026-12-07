'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Loader2, ZoomIn, ZoomOut, Maximize2, Building2, FolderKanban, X, ArrowUpRight, Info } from 'lucide-react';
import { apiClient } from '@/api/client';
import type { NetworkEdge, NetworkGraphParams, NetworkGraphResponse, NetworkNode } from '@/api/types';
import { formatInrCrore } from '@/utils/format';

/* ------------------------------------------------------------------ layout */

const W = 1000;
const H = 680;

interface Placed extends NetworkNode {
  x: number;
  y: number;
  r: number;
}

/** Deterministic seeded PRNG, so the same graph always gets the same layout. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function radiusFor(n: NetworkNode): number {
  const base = n.type === 'project' ? 5 : 4;
  return base + Math.sqrt(Math.max(1, n.degree)) * 2;
}

/** Small force-directed layout: charge repulsion, edge springs, centering. O(n²), fine for a few hundred nodes. */
function layout(nodes: NetworkNode[], edges: NetworkEdge[]): Placed[] {
  const rand = mulberry32(nodes.length * 7919 + edges.length);
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const pos = nodes.map((n, i) => {
    const a = (i / nodes.length) * Math.PI * 2;
    const ring = n.type === 'project' ? 120 : 260;
    return { x: W / 2 + Math.cos(a) * ring + rand() * 40, y: H / 2 + Math.sin(a) * ring * 0.7 + rand() * 40, vx: 0, vy: 0 };
  });
  const links = edges.map((e) => [idx.get(e.source), idx.get(e.target)]).filter((l): l is [number, number] => l[0] !== undefined && l[1] !== undefined);
  const iterations = 320;
  for (let it = 0; it < iterations; it++) {
    const alpha = 1 - it / iterations;
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          dx = rand() - 0.5;
          dy = rand() - 0.5;
          d2 = 1;
        }
        if (d2 > 160000) continue;
        const f = (3200 * alpha) / d2;
        pos[i].vx -= dx * f;
        pos[i].vy -= dy * f;
        pos[j].vx += dx * f;
        pos[j].vy += dy * f;
      }
    }
    for (const [a, b] of links) {
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = ((d - 64) / d) * 0.05 * alpha;
      pos[a].vx += dx * f;
      pos[a].vy += dy * f;
      pos[b].vx -= dx * f;
      pos[b].vy -= dy * f;
    }
    for (const p of pos) {
      p.vx += (W / 2 - p.x) * 0.004 * alpha;
      p.vy += (H / 2 - p.y) * 0.006 * alpha;
      p.x += p.vx * 0.5;
      p.y += p.vy * 0.5;
      p.vx *= 0.6;
      p.vy *= 0.6;
    }
  }
  // Fit into the canvas with a margin.
  const xs = pos.map((p) => p.x);
  const ys = pos.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((W - 120) / (maxX - minX || 1), (H - 100) / (maxY - minY || 1), 2);
  return nodes.map((n, i) => ({
    ...n,
    x: W / 2 + (pos[i].x - (minX + maxX) / 2) * s,
    y: H / 2 + (pos[i].y - (minY + maxY) / 2) * s,
    r: radiusFor(n),
  }));
}

/* ------------------------------------------------------------------ view */

const NODE_STYLE: Record<string, { fill: string; label: string; icon: typeof Building2 }> = {
  vendor: { fill: 'rgb(var(--series-1))', label: 'Vendor', icon: Building2 },
  project: { fill: 'rgb(var(--series-2))', label: 'Project', icon: FolderKanban },
};
const styleFor = (type: string) => NODE_STYLE[type] ?? NODE_STYLE.vendor;

function NodeShape({ n, dim, active }: { n: Placed; dim: boolean; active: boolean }) {
  const st = styleFor(n.type);
  const common = {
    fill: st.fill,
    fillOpacity: dim ? 0.15 : 0.9,
    stroke: active ? 'rgb(var(--ink))' : 'rgb(var(--surface))',
    strokeWidth: active ? 2.5 : 2,
    style: { transition: 'fill-opacity 150ms' },
  };
  // Shape is the secondary encoding: vendors are circles, projects rounded squares.
  return n.type === 'project' ? (
    <rect x={n.x - n.r} y={n.y - n.r} width={n.r * 2} height={n.r * 2} rx={4} {...common} />
  ) : (
    <circle cx={n.x} cy={n.y} r={n.r} {...common} />
  );
}

export interface NetworkGraphProps {
  height?: number;
  params?: NetworkGraphParams;
}

export const NetworkGraph: React.FC<NetworkGraphProps> = ({ height = 640, params = {} }) => {
  const { data, isLoading, isError, error } = useQuery<NetworkGraphResponse>({
    queryKey: ['network', params],
    queryFn: () => apiClient.getNetworkGraph(params),
    staleTime: 5 * 60_000,
  });

  const placed = useMemo(() => (data?.nodes.length ? layout(data.nodes, data.edges) : []), [data]);
  const byId = useMemo(() => new Map(placed.map((n) => [n.id, n])), [placed]);
  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of data?.edges ?? []) {
      if (!m.has(e.source)) m.set(e.source, new Set());
      if (!m.has(e.target)) m.set(e.target, new Set());
      m.get(e.source)!.add(e.target);
      m.get(e.target)!.add(e.source);
    }
    return m;
  }, [data]);
  // Label only the busiest nodes by default; everything else on hover.
  const labelled = useMemo(() => {
    const top = placed.filter((n) => n.type !== 'project').sort((a, b) => b.degree - a.degree).slice(0, 8);
    return new Set(top.map((n) => n.id));
  }, [placed]);

  const [hover, setHover] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const focus = hover ?? selectedId;
  const focusSet = focus ? new Set([focus, ...(neighbours.get(focus) ?? [])]) : null;

  const zoomBy = (f: number) => setView((v) => ({ ...v, k: Math.min(4, Math.max(0.5, v.k * f)) }));
  const onWheel = (e: React.WheelEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    // Zoom about the pointer, in viewBox units.
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    setView((v) => {
      const k = Math.min(4, Math.max(0.5, v.k * f));
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  };

  if (isLoading) {
    return (
      <div className="panel grid place-items-center" style={{ height }}>
        <div className="flex flex-col items-center gap-2 text-xs text-ink-3">
          <Loader2 className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
          Building the relationship graph…
        </div>
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="panel grid place-items-center p-8 text-center" style={{ height }}>
        <p className="text-sm text-ink-2">The network could not be loaded. {error instanceof Error ? error.message : ''}</p>
      </div>
    );
  }
  if (data.nodes.length === 0) {
    return (
      <div className="panel grid place-items-center p-8 text-center" style={{ height }}>
        <div className="max-w-md space-y-2">
          <Info className="mx-auto h-6 w-6 text-accent" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">No relationships to show for these settings</p>
          <p className="text-xs text-ink-3">{data.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div className="panel relative overflow-hidden" style={{ height }}>
        <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className={`relative h-full w-full touch-none select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          role="img"
          aria-label={`Relationship network: ${data.summary.total_nodes} nodes and ${data.summary.total_edges} links. ${data.message}`}
          onWheel={onWheel}
          onPointerDown={(e) => {
            if ((e.target as Element).closest('[data-node]')) return;
            drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
            setDragging(true);
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            const rect = svgRef.current?.getBoundingClientRect();
            if (!d || !rect) return;
            const sx = W / rect.width;
            setView((v) => ({ ...v, x: d.vx + (e.clientX - d.x) * sx, y: d.vy + (e.clientY - d.y) * sx }));
          }}
          onPointerUp={() => {
            drag.current = null;
            setDragging(false);
          }}
          onClick={(e) => {
            if (!(e.target as Element).closest('[data-node]')) setSelectedId(null);
          }}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {data.edges.map((e) => {
              const a = byId.get(e.source);
              const b = byId.get(e.target);
              if (!a || !b) return null;
              const on = focusSet ? focusSet.has(e.source) && focusSet.has(e.target) && (e.source === focus || e.target === focus) : false;
              return (
                <line
                  key={e.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={on ? 'rgb(var(--accent))' : 'rgb(var(--ink-3))'}
                  strokeOpacity={on ? 0.9 : focusSet ? 0.05 : 0.22}
                  strokeWidth={(on ? 1.6 : 1) * Math.min(3, 0.8 + e.weight * 0.35)}
                />
              );
            })}
            {placed.map((n) => {
              const dim = focusSet ? !focusSet.has(n.id) : false;
              const showLabel = !dim && (labelled.has(n.id) || n.id === focus || (focusSet?.has(n.id) ?? false));
              return (
                <g
                  key={n.id}
                  data-node
                  tabIndex={0}
                  role="button"
                  aria-label={`${styleFor(n.type).label}: ${n.label}, ${n.degree} connections`}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(n.id)}
                  onBlur={() => setHover(null)}
                  onClick={() => setSelectedId(n.id === selectedId ? null : n.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(n.id);
                    }
                  }}
                >
                  <circle cx={n.x} cy={n.y} r={n.r + 6} fill="transparent" />
                  <NodeShape n={n} dim={dim} active={n.id === selectedId || n.id === hover} />
                  {showLabel && (
                    <text
                      x={n.x}
                      y={n.y + n.r + 12}
                      textAnchor="middle"
                      className="pointer-events-none fill-ink font-sans text-[10px] font-medium"
                      style={{ paintOrder: 'stroke', stroke: 'rgb(var(--canvas))', strokeWidth: 3, strokeLinejoin: 'round' }}
                    >
                      {n.label.length > 28 ? `${n.label.slice(0, 27)}…` : n.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Legend (2 node types) */}
        <div className="absolute left-3 top-3 flex items-center gap-3 rounded-lg border border-line bg-surface/90 px-3 py-1.5 text-2xs text-ink-2 backdrop-blur">
          <span className="flex items-center gap-1.5">
            <svg width="10" height="10" aria-hidden="true">
              <circle cx="5" cy="5" r="4.5" fill="rgb(var(--series-1))" />
            </svg>
            Vendor
          </span>
          {placed.some((n) => n.type === 'project') && (
            <span className="flex items-center gap-1.5">
              <svg width="10" height="10" aria-hidden="true">
                <rect width="10" height="10" rx="2" fill="rgb(var(--series-2))" />
              </svg>
              Project
            </span>
          )}
          <span className="text-ink-3">· size = connections</span>
        </div>

        {/* Zoom controls */}
        <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-lg border border-line bg-surface/90 backdrop-blur">
          {[
            { icon: ZoomIn, label: 'Zoom in', fn: () => zoomBy(1.25) },
            { icon: ZoomOut, label: 'Zoom out', fn: () => zoomBy(0.8) },
            { icon: Maximize2, label: 'Reset view', fn: () => setView({ k: 1, x: 0, y: 0 }) },
          ].map(({ icon: Icon, label, fn }) => (
            <button key={label} type="button" onClick={fn} aria-label={label} title={label} className="grid h-8 w-8 place-items-center text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>

        {/* Hover tooltip */}
        {hover && byId.get(hover) && hover !== selectedId && (
          <div className="pointer-events-none absolute bottom-3 left-3 max-w-xs rounded-lg border border-line bg-surface/95 px-3 py-2 shadow-panel backdrop-blur" role="status">
            <div className="text-3xs uppercase tracking-wider text-ink-3">{styleFor(byId.get(hover)!.type).label}</div>
            <div className="text-xs font-semibold text-ink">{byId.get(hover)!.label}</div>
            <div className="font-mono text-3xs text-ink-3">{byId.get(hover)!.degree} connections · click for details</div>
          </div>
        )}
      </div>

      <NodeDetails node={selected} data={data} byId={byId} onClose={() => setSelectedId(null)} onPick={setSelectedId} />
    </div>
  );
};

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-surface-2/60 p-2.5 ring-1 ring-line">
      <div className="text-3xs uppercase tracking-wider text-ink-3">{label}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">{value}</div>
    </div>
  );
}

function NodeDetails({
  node,
  data,
  byId,
  onClose,
  onPick,
}: {
  node?: Placed;
  data: NetworkGraphResponse;
  byId: Map<string, Placed>;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  if (!node) {
    const top = [...byId.values()].filter((n) => n.type === 'vendor').sort((a, b) => b.degree - a.degree).slice(0, 8);
    return (
      <aside className="panel flex flex-col p-4">
        <div className="eyebrow">Most connected vendors</div>
        <p className="mt-1 text-2xs text-ink-3">Select a node in the graph or a name below.</p>
        <ol className="mt-3 space-y-1">
          {top.map((n, i) => (
            <li key={n.id}>
              <button type="button" onClick={() => onPick(n.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2">
                <span className="w-4 font-mono text-3xs text-ink-3">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-ink">{n.label}</span>
                <span className="font-mono text-2xs tabular-nums text-ink-2">{n.degree}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-auto pt-4 text-3xs leading-relaxed text-ink-3">{data.message}</p>
      </aside>
    );
  }

  const st = styleFor(node.type);
  const Icon = st.icon;
  const attrs = (node.attributes ?? {}) as Record<string, unknown>;
  const linked = data.edges
    .filter((e) => e.source === node.id || e.target === node.id)
    .map((e) => ({ edge: e, other: byId.get(e.source === node.id ? e.target : e.source) }))
    .filter((x): x is { edge: NetworkEdge; other: Placed } => Boolean(x.other))
    .sort((a, b) => Number(b.edge.details?.value_inr ?? b.edge.weight) - Number(a.edge.details?.value_inr ?? a.edge.weight));
  const num = (k: string) => (typeof attrs[k] === 'number' ? (attrs[k] as number) : undefined);

  return (
    <aside className="panel flex max-h-[640px] flex-col overflow-hidden animate-fade-up">
      <div className="flex items-start gap-3 border-b border-line p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-canvas" style={{ background: st.fill }}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-3xs uppercase tracking-wider text-ink-3">{st.label}</div>
          <h3 className="text-sm font-semibold leading-snug text-ink">{node.label}</h3>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="grid h-7 w-7 place-items-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">
        {node.type === 'vendor' ? (
          <>
            <Stat label="Projects" value={num('projects') ?? node.degree} />
            <Stat label="Awards" value={num('awards') ?? '—'} />
            <Stat label="Award value" value={formatInrCrore(num('total_value_inr'), 1)} />
            <Stat label="Country" value={(attrs.country as string) || '—'} />
          </>
        ) : node.type === 'project' ? (
          <>
            <Stat label="Repeat winners" value={num('repeat_winners') ?? node.degree} />
            <Stat label="Value shown" value={formatInrCrore(num('value_inr'), 1)} />
            <Stat label="Project code" value={(attrs.project_code as string) || '—'} />
            <Stat label="Links" value={node.degree} />
          </>
        ) : (
          <Stat label="Connections" value={node.degree} />
        )}
      </div>
      {node.type === 'vendor' && !node.id.startsWith('project:') && (
        <div className="px-4">
          <Link href={`/entities/vendors/${node.id}`} className="btn btn-ghost w-full">
            Open vendor profile <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}
      <div className="eyebrow px-4 pb-1 pt-4">Connected {node.type === 'vendor' ? 'projects' : 'vendors'} ({linked.length})</div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {linked.map(({ edge, other }) => (
          <li key={edge.id}>
            <button type="button" onClick={() => onPick(other.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2">
              <span className="min-w-0 flex-1 truncate text-xs text-ink-2">{other.label}</span>
              <span className="shrink-0 font-mono text-3xs tabular-nums text-ink-3">
                {edge.details?.value_inr !== undefined ? formatInrCrore(Number(edge.details.value_inr), 1) : `×${edge.weight}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
