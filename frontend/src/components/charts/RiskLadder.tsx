'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { RISK_META, toRiskLevel, type RiskLevel } from '@/lib/risk';

export interface LadderRow {
  band: string;
  count: number;
  percentage: number;
}

const ORDER: RiskLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/**
 * Risk-band ladder. A stacked bar would hide High/Critical (well under 1%), so
 * each band gets its own row: icon + label + count + share, and a thin bar on a
 * log-ish scale so that the smallest bands stay visible. Rows link to the queue.
 */
export function RiskLadder({ rows }: { rows: LadderRow[] }) {
  const byLevel = new Map(rows.map((r) => [toRiskLevel(r.band), r]));
  const max = Math.max(1, ...rows.map((r) => r.count));
  const scale = (n: number) => (n <= 0 ? 0 : Math.max(2, (Math.log10(n + 1) / Math.log10(max + 1)) * 100));

  return (
    <ul className="space-y-1.5">
      {ORDER.map((level) => {
        const meta = RISK_META[level];
        const row = byLevel.get(level);
        const count = row?.count ?? 0;
        const pct = row?.percentage ?? 0;
        const Icon = meta.icon;
        return (
          <li key={level}>
            <Link
              href={`/procurement/contracts?risk_band=${meta.label}`}
              className="group grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-surface-2"
              aria-label={`${meta.label} risk: ${count.toLocaleString('en-IN')} notices, ${pct}% of all. Open in records.`}
            >
              <span className={`flex items-center gap-2 text-xs font-semibold ${meta.text}`}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {meta.label}
              </span>
              <span className="relative h-1.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-line/60">
                <span className={`absolute inset-y-0 left-0 rounded-full ${meta.fill}`} style={{ width: `${scale(count)}%` }} />
              </span>
              <span className="flex items-center gap-2 text-right">
                <span className="font-mono text-sm font-semibold tabular-nums text-ink">{count.toLocaleString('en-IN')}</span>
                <span className="w-14 font-mono text-2xs tabular-nums text-ink-3">{pct < 0.01 && count > 0 ? '<0.01' : pct.toFixed(2)}%</span>
                <ChevronRight className="h-3.5 w-3.5 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              </span>
            </Link>
          </li>
        );
      })}
      <li className="px-2.5 pt-1 text-3xs text-ink-3">Bar length uses a log scale so that rare bands stay visible. Exact counts are shown on the right.</li>
    </ul>
  );
}
