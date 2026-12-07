'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Loader2, ArrowRight, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { useVendors } from '@/api/hooks';
import { VendorSortBy } from '@/api/types';
import { formatInrCrore } from '@/utils/format';

const PAGE_SIZE = 25;

const SORT_OPTIONS: { value: VendorSortBy; label: string }[] = [
  { value: 'total_value', label: 'Total awarded value' },
  { value: 'total_awards', label: 'Number of awards' },
  { value: 'last_award_date', label: 'Most recent award' },
  { value: 'vendor_name', label: 'Name (A–Z)' },
];

export default function VendorsDirectoryPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<VendorSortBy>('total_value');
  const [page, setPage] = useState(1);

  // Debounce typing so each keystroke does not hit the API.
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const { data, isLoading, isError, isFetching } = useVendors({
    page,
    page_size: PAGE_SIZE,
    search: search || undefined,
    sort_by: sortBy,
    sort_order: sortBy === 'vendor_name' ? 'asc' : 'desc',
  });

  const vendors = data?.items ?? [];
  const totalPages = data?.total_pages ?? 1;

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            ENTITY REGISTRY
          </span>
          {data && (
            <span className="text-2xs font-mono text-slate-400">{data.total.toLocaleString('en-IN')} vendors</span>
          )}
        </div>
        <h2 className="text-lg font-bold text-slate-900">Vendor Registry</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Suppliers that won World Bank–financed contracts in India, with names normalized for entity resolution.
        </p>
        <p className="text-2xs text-slate-500 mt-2 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-px text-slate-400" aria-hidden="true" />
          Award data covers all Indian states. Only awards matched to an Assam tender notice are counted as linked tenders.
          Values are converted from USD at historical RBI rates.
        </p>
      </div>

      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-1">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search vendors by name (e.g. Larsen, Tata, Infrastructure)…"
            aria-label="Search vendors by name"
            className="w-full text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
          />
          {isFetching && !isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" aria-hidden="true" />}
        </div>
        <label className="flex items-center gap-2 text-2xs font-semibold text-slate-600">
          Sort by
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as VendorSortBy);
              setPage(1);
            }}
            className="text-xs border border-slate-300 rounded-md px-2 py-1 text-slate-900 bg-white"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 flex flex-col items-center justify-center text-slate-500 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-slate-700" aria-hidden="true" />
            <span className="text-xs font-medium">Loading vendors…</span>
          </div>
        ) : isError ? (
          <div className="p-12 text-center text-red-700 text-xs">Could not load vendors from the API.</div>
        ) : vendors.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">No vendors match your search.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Country</th>
                  <th className="text-right">Awards</th>
                  <th className="text-right">Awarded value</th>
                  <th className="text-right">Linked tenders</th>
                  <th>Last award</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v.vendor_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="max-w-xs">
                      <div className="font-semibold text-xs text-slate-900 truncate">{v.vendor_name}</div>
                      {v.raw_name !== v.vendor_name && (
                        <div className="text-2xs text-slate-400 truncate">{v.raw_name}</div>
                      )}
                    </td>
                    <td className="text-xs text-slate-700">{v.country || '—'}</td>
                    <td className="font-mono text-xs text-slate-800 text-right">{v.stats.total_awards}</td>
                    <td className="font-mono text-xs font-semibold text-slate-900 text-right">
                      {formatInrCrore(v.stats.total_award_value_inr)}
                    </td>
                    <td className="font-mono text-xs text-right">
                      {v.stats.linked_tenders > 0 ? (
                        <span className="text-blue-700 font-bold">{v.stats.linked_tenders}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="font-mono text-2xs text-slate-600">{v.stats.last_award_date ?? '—'}</td>
                    <td>
                      <Link
                        href={`/entities/vendors/${v.vendor_id}`}
                        className="inline-flex items-center gap-1 text-2xs font-bold text-blue-700 hover:text-blue-900 hover:underline"
                      >
                        <span>Profile</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 text-2xs text-slate-600">
            <span>
              Page {page} of {totalPages.toLocaleString('en-IN')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded-md disabled:opacity-40"
              >
                <ChevronLeft className="w-3 h-3" aria-hidden="true" /> Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded-md disabled:opacity-40"
              >
                Next <ChevronRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
