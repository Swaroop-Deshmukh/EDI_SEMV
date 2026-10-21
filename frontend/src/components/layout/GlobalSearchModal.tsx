'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, X, FileText, Building2, Briefcase, ArrowRight, Loader2 } from 'lucide-react';
import { apiClient } from '@/api/client';
import Link from 'next/link';

export interface GlobalSearchResult {
  id: string;
  type: 'CONTRACT' | 'BUYER' | 'CASE';
  title: string;
  subtitle: string;
  link: string;
  riskBadge?: string;
}

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const [tendersRes, buyersRes] = await Promise.allSettled([
          apiClient.getTenders({ search: trimmed, page_size: 5 }),
          apiClient.getBuyers({ search: trimmed, page_size: 3 }),
        ]);

        const mapped: GlobalSearchResult[] = [];

        if (tendersRes.status === 'fulfilled' && tendersRes.value?.items) {
          for (const t of tendersRes.value.items) {
            mapped.push({
              id: t.tender_id,
              type: 'CONTRACT',
              title: t.title || t.ocid,
              subtitle: `OCID: ${t.ocid} • Buyer: ${t.buyer_name || 'Procuring Dept'} • ₹${((t.estimated_value || 0) / 100000).toFixed(1)} L`,
              link: `/procurement/contracts/${t.tender_id}`,
              riskBadge: t.risk_band || undefined,
            });
          }
        }

        if (buyersRes.status === 'fulfilled' && buyersRes.value?.items) {
          for (const b of buyersRes.value.items) {
            mapped.push({
              id: b.buyer_id,
              type: 'BUYER',
              title: b.name,
              subtitle: `${b.total_tenders} tenders • Total Value: ₹${(b.total_estimated_value / 10000000).toFixed(2)} Cr`,
              link: `/entities/buyers`,
              riskBadge: b.high_risk_tenders > 0 ? `${b.high_risk_tenders} Elevated` : undefined,
            });
          }
        }

        setResults(mapped);
      } catch (err) {
        console.error('Global search error:', err);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const getResultIcon = (type: GlobalSearchResult['type']) => {
    switch (type) {
      case 'CONTRACT':
        return <FileText className="w-4 h-4 text-blue-600" aria-hidden="true" />;
      case 'BUYER':
        return <Building2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />;
      case 'CASE':
        return <Briefcase className="w-4 h-4 text-amber-600" aria-hidden="true" />;
      default:
        return <Search className="w-4 h-4 text-slate-500" aria-hidden="true" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
    >
      <div className="w-full max-w-2xl bg-white rounded-lg shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-100">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-slate-200 bg-slate-50">
          <Search className="w-5 h-5 text-slate-400 mr-3 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tender notices, OCIDs, or procuring authorities..."
            className="w-full text-sm bg-transparent border-none focus:outline-hidden text-slate-900 placeholder:text-slate-400"
            aria-label="Search query"
          />
          {isLoading && <Loader2 className="w-4 h-4 animate-spin text-slate-400 mr-2" aria-hidden="true" />}
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="p-1 hover:bg-slate-200 rounded text-slate-400 mr-2"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-2xs font-mono bg-slate-200 text-slate-600 rounded border border-slate-300">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="p-2 overflow-y-auto divide-y divide-slate-100 max-h-[460px]">
          {query.trim().length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-xs text-slate-500">
                Type an OCID, tender title, keyword, or procuring entity to search across all 34,232 live records.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {['Works', 'Medical', 'Bridge', 'Water', 'PWD'].map((suggest) => (
                  <button
                    key={suggest}
                    onClick={() => setQuery(suggest)}
                    className="text-2xs font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded transition-colors"
                  >
                    {suggest}
                  </button>
                ))}
              </div>
            </div>
          ) : results.length === 0 && !isLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No matching records found for &ldquo;<span className="font-semibold text-slate-700">{query}</span>&rdquo;.
            </div>
          ) : (
            results.map((res) => (
              <Link
                key={res.id + res.type}
                href={res.link}
                onClick={onClose}
                className="flex items-center justify-between p-3 rounded-md hover:bg-slate-50 transition-colors group"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded bg-slate-100 border border-slate-200 mt-0.5 shrink-0">
                    {getResultIcon(res.type)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-1">
                        {res.title}
                      </span>
                      {res.riskBadge && (
                        <span className="text-3xs font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                          {res.riskBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-2xs text-slate-500 mt-0.5 line-clamp-1">
                      {res.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors shrink-0 ml-2" aria-hidden="true" />
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
