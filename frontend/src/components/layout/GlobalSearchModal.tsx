'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  FileText,
  Building2,
  Landmark,
  ArrowRight,
  Loader2,
  LayoutDashboard,
  ShieldAlert,
  Share2,
  CornerDownLeft,
  type LucideIcon,
} from 'lucide-react';
import { apiClient } from '@/api/client';
import { RiskBadge } from '@/components/common/RiskBadge';

export interface GlobalSearchResult {
  id: string;
  type: 'TENDER' | 'BUYER' | 'VENDOR' | 'PAGE';
  title: string;
  subtitle: string;
  link: string;
  riskBand?: string | null;
  riskScore?: number | null;
}

const TYPE_META: Record<GlobalSearchResult['type'], { label: string; icon: LucideIcon }> = {
  TENDER: { label: 'Tenders', icon: FileText },
  VENDOR: { label: 'Vendors', icon: Building2 },
  BUYER: { label: 'Procuring departments', icon: Landmark },
  PAGE: { label: 'Jump to', icon: ArrowRight },
};

const QUICK_LINKS: GlobalSearchResult[] = [
  { id: 'p-overview', type: 'PAGE', title: 'Overview dashboard', subtitle: 'KPIs, risk bands and trends', link: '/overview' },
  { id: 'p-queue', type: 'PAGE', title: 'Elevated-risk queue', subtitle: 'High and Critical notices', link: '/investigations/queue?risk_band=High' },
  { id: 'p-vendors', type: 'PAGE', title: 'Vendor registry', subtitle: 'Suppliers and their awards', link: '/entities/vendors' },
  { id: 'p-network', type: 'PAGE', title: 'Relationship network', subtitle: 'Repeat winners across projects', link: '/network' },
];
const PAGE_ICONS: Record<string, LucideIcon> = {
  'p-overview': LayoutDashboard,
  'p-queue': ShieldAlert,
  'p-vendors': Building2,
  'p-network': Share2,
};

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

async function searchEverything(q: string): Promise<GlobalSearchResult[]> {
  const [tenders, vendors, buyers] = await Promise.allSettled([
    apiClient.getTenders({ search: q, page_size: 5 }),
    apiClient.getVendors({ search: q, page_size: 4 }),
    apiClient.getBuyers({ search: q, page_size: 3 }),
  ]);
  const out: GlobalSearchResult[] = [];
  if (tenders.status === 'fulfilled') {
    for (const t of tenders.value.items) {
      out.push({
        id: t.tender_id,
        type: 'TENDER',
        title: t.title || t.ocid,
        subtitle: `${t.ocid} · ${t.buyer_name || 'Procuring department'} · ₹${((t.estimated_value || 0) / 1e5).toFixed(1)} L`,
        link: `/procurement/contracts/${t.tender_id}`,
        riskBand: t.risk_band,
        riskScore: t.risk_score,
      });
    }
  }
  if (vendors.status === 'fulfilled') {
    for (const v of vendors.value.items) {
      out.push({
        id: v.vendor_id,
        type: 'VENDOR',
        title: v.vendor_name,
        subtitle: `${v.stats.total_awards} awards · ₹${(v.stats.total_award_value_inr / 1e7).toFixed(1)} Cr · ${v.country ?? '—'}`,
        link: `/entities/vendors/${v.vendor_id}`,
      });
    }
  }
  if (buyers.status === 'fulfilled') {
    for (const b of buyers.value.items) {
      out.push({
        id: b.buyer_id,
        type: 'BUYER',
        title: b.buyer_name,
        subtitle: `${b.stats.total_tenders.toLocaleString('en-IN')} notices · ${b.stats.high_risk_tenders} elevated`,
        link: `/investigations/queue?buyer_id=${b.buyer_id}&search=${encodeURIComponent(b.buyer_name)}`,
      });
    }
  }
  return out;
}

/** Command palette. Mount it only while open; unmounting resets its state. */
export const GlobalSearchModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const trimmed = query.trim();
  const debounced = useDebounced(trimmed, 220);

  const { data, isFetching } = useQuery({
    queryKey: ['global-search', debounced],
    queryFn: () => searchEverything(debounced),
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });

  const results = useMemo(() => (trimmed.length >= 2 ? (data ?? []) : QUICK_LINKS), [trimmed, data]);
  const isSearching = trimmed.length >= 2 && (isFetching || debounced !== trimmed);
  const safeIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [safeIndex]);

  if (!isOpen) return null;

  const go = (r: GlobalSearchResult) => {
    onClose();
    router.push(r.link);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(Math.min(safeIndex + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(Math.max(safeIndex - 1, 0));
    } else if (e.key === 'Enter' && results[safeIndex]) {
      e.preventDefault();
      go(results[safeIndex]);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Global search">
      <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm animate-fade-up" onClick={onClose} aria-hidden="true" />

      <div className="panel-glow relative w-full max-w-2xl overflow-hidden animate-fade-up">
        <div className="flex items-center gap-3 border-b border-line px-4">
          {isSearching ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onInputKey}
            placeholder="Search tenders, vendors, departments, OCIDs…"
            aria-label="Search query"
            aria-controls="global-search-results"
            className="h-14 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-3xs text-ink-3">ESC</kbd>
        </div>

        <ul id="global-search-results" ref={listRef} role="listbox" className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 && !isSearching && (
            <li className="px-3 py-10 text-center text-xs text-ink-3">No matches for &ldquo;{trimmed}&rdquo;.</li>
          )}
          {results.map((r, i) => {
            const meta = TYPE_META[r.type];
            const Icon = r.type === 'PAGE' ? (PAGE_ICONS[r.id] ?? meta.icon) : meta.icon;
            const header = i === 0 || results[i - 1].type !== r.type ? meta.label : null;
            const active = i === safeIndex;
            return (
              <React.Fragment key={`${r.type}-${r.id}`}>
                {header && <li className="eyebrow px-3 pb-1 pt-3 first:pt-1">{header}</li>}
                <li
                  data-index={i}
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => go(r)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                    active ? 'bg-accent/10 ring-1 ring-accent/30' : 'hover:bg-surface-2'
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${active ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-ink-3'}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{r.title}</span>
                    <span className="block truncate text-2xs text-ink-3">{r.subtitle}</span>
                  </span>
                  {r.riskBand && <RiskBadge score={Math.round(r.riskScore ?? 0)} level={r.riskBand.toUpperCase() as never} size="sm" />}
                  {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />}
                </li>
              </React.Fragment>
            );
          })}
        </ul>

        <div className="flex items-center gap-4 border-t border-line bg-surface-2/60 px-4 py-2 text-3xs text-ink-3">
          <span>
            <kbd className="font-mono">↑↓</kbd> navigate
          </span>
          <span>
            <kbd className="font-mono">↵</kbd> open
          </span>
          <span className="ml-auto">Searches live tender, vendor and department records</span>
        </div>
      </div>
    </div>
  );
};
