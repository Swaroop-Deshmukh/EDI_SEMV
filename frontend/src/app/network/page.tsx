'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Share2, MapPin, Layers, Boxes, Waypoints } from 'lucide-react';
import { NetworkGraph } from '@/components/common/NetworkGraph';
import { apiClient } from '@/api/client';
import type { NetworkGraphParams, NetworkMode } from '@/api/types';

const MODES: { value: NetworkMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Auto', hint: 'Co-bidding when bid rosters exist, otherwise co-award' },
  { value: 'co_award', label: 'Co-award', hint: 'Vendors linked to the projects they won in' },
  { value: 'co_bid', label: 'Co-bidding', hint: 'Vendors that bid on the same tenders' },
];

export default function NetworkPage() {
  const [mode, setMode] = useState<NetworkMode>('auto');
  const [assamOnly, setAssamOnly] = useState(false);
  const [minProjects, setMinProjects] = useState(3);

  const params: NetworkGraphParams = mode === 'co_bid' ? { mode } : { mode, assam_only: assamOnly, min_projects: minProjects };
  // Same query key as the graph, so this shares its cached response.
  const { data } = useQuery({
    queryKey: ['network', params],
    queryFn: () => apiClient.getNetworkGraph(params),
    staleTime: 5 * 60_000,
  });
  const coBid = (data?.mode ?? mode) === 'co_bid';

  return (
    <div className="space-y-5">
      <section className="panel-glow relative overflow-hidden p-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-series-2/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="eyebrow flex items-center gap-1.5">
              <Share2 className="h-3 w-3" aria-hidden="true" /> Relationship intelligence
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">Relationship network</h1>
            <p className="mt-1.5 text-sm text-ink-2">
              {coBid
                ? 'Vendors linked when they bid on the same tenders. Dense clusters can point to bid rotation or cover bidding.'
                : 'Repeat winners linked to the World Bank projects they won contracts in. Vendors that recur across many projects, or cluster around the same few, deserve a closer look.'}
            </p>
          </div>
          {data && (
            <dl className="grid grid-cols-3 gap-2">
              {[
                { icon: Boxes, label: 'Nodes', value: data.summary.total_nodes },
                { icon: Waypoints, label: 'Links', value: data.summary.total_edges },
                { icon: Layers, label: 'Clusters', value: data.summary.connected_components },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="rounded-xl bg-surface-2/70 px-4 py-2.5 ring-1 ring-line">
                  <dt className="flex items-center gap-1 text-3xs uppercase tracking-wider text-ink-3">
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd className="font-display text-xl font-semibold tabular-nums text-ink">{value.toLocaleString('en-IN')}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {/* Controls: one row, above the chart */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Network type">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              title={m.hint}
              aria-pressed={mode === m.value}
              onClick={() => setMode(m.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${mode === m.value ? 'bg-accent/15 text-accent' : 'text-ink-3 hover:text-ink'}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {!coBid && (
          <>
            <button
              type="button"
              aria-pressed={assamOnly}
              onClick={() => setAssamOnly((v) => !v)}
              className={`chip cursor-pointer transition-colors ${assamOnly ? 'border-accent/50 text-accent' : 'text-ink-3 hover:text-ink'}`}
            >
              <MapPin className="h-3 w-3" aria-hidden="true" />
              Assam projects only
            </button>
            <label className="flex items-center gap-2 text-xs text-ink-3">
              Min. projects per vendor
              <select value={minProjects} onChange={(e) => setMinProjects(Number(e.target.value))} className="field h-8 w-16 py-0">
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <span className="ml-auto text-2xs text-ink-3">Scroll to zoom · drag to pan · click a node for details</span>
      </div>

      <NetworkGraph height={640} params={params} />

      <p className="text-3xs text-ink-3">
        A link shows a recorded contract award or shared bid. It does not show collusion by itself. Use it as a lead and check it against tender documents.
      </p>
    </div>
  );
}
