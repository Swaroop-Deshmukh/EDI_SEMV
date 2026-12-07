'use client';

import React, { Suspense, useState, useTransition } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  ShieldAlert,
  Search,
  Filter,
  ArrowRight,
  Download,
  RotateCcw,
  Building2,
  Calendar,
  DollarSign,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useTenders } from '@/api/hooks';
import { RiskBand, TendersFilterParams } from '@/api/types';
import { RiskBadge } from '@/components/common/RiskBadge';
import { exportToCsv } from '@/utils/export';
import { parseRedFlags } from '@/utils/adapters';

function InvestigationQueueContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // The URL is the single source of truth for filters, so drill-down links and the
  // back button always agree with what is shown.
  const selectedRisk = (searchParams.get('risk_band') as RiskBand | null) || 'ALL';
  const selectedCategory = searchParams.get('category') || 'ALL';
  const urlSearch = searchParams.get('search') || '';
  const buyerId = searchParams.get('buyer_id') || undefined;
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const sortBy = (searchParams.get('sort_by') as TendersFilterParams['sort_by']) || 'risk_score';
  const sortOrder = (searchParams.get('sort_order') as TendersFilterParams['sort_order']) || 'desc';
  const pageSize = 15;

  // The search box keeps its own text while typing; it resets when the URL search changes.
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [syncedSearch, setSyncedSearch] = useState(urlSearch);
  if (urlSearch !== syncedSearch) {
    setSyncedSearch(urlSearch);
    setSearchQuery(urlSearch);
  }

  const updateUrlParams = (newRisk: string, newCat: string, newSearch: string, newPage: number) => {
    const params = new URLSearchParams();
    if (newRisk && newRisk !== 'ALL') params.set('risk_band', newRisk);
    if (newCat && newCat !== 'ALL') params.set('category', newCat);
    if (newSearch.trim()) params.set('search', newSearch.trim());
    if (buyerId) params.set('buyer_id', buyerId);
    if (newPage > 1) params.set('page', newPage.toString());
    if (sortBy && sortBy !== 'risk_score') params.set('sort_by', sortBy);
    if (sortOrder && sortOrder !== 'desc') params.set('sort_order', sortOrder);

    startTransition(() => {
      router.replace(`/investigations/queue?${params.toString()}`);
    });
  };

  const handleRiskChange = (val: RiskBand | 'ALL') => updateUrlParams(val, selectedCategory, searchQuery, 1);
  const handleCategoryChange = (val: string) => updateUrlParams(selectedRisk, val, searchQuery, 1);
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setSyncedSearch(val.trim());
    updateUrlParams(selectedRisk, selectedCategory, val, 1);
  };
  const handlePageChange = (newPage: number) => updateUrlParams(selectedRisk, selectedCategory, searchQuery, newPage);
  const handleResetFilters = () => {
    setSearchQuery('');
    setSyncedSearch('');
    startTransition(() => {
      router.replace('/investigations/queue');
    });
  };

  const {
    data: tendersData,
    isLoading,
    isError,
    error,
    refetch,
  } = useTenders({
    search: urlSearch || undefined,
    risk_band: selectedRisk === 'ALL' ? undefined : selectedRisk,
    category: selectedCategory === 'ALL' ? undefined : selectedCategory,
    buyer_id: buyerId,
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    page_size: pageSize,
  });

  const tenders = tendersData?.items || [];
  const total = tendersData?.total || 0;
  const totalPages = tendersData?.total_pages || 1;

  const handleExportCsv = () => {
    const headers = [
      'Tender ID',
      'OCID',
      'Notice Title',
      'Procuring Entity',
      'Category',
      'Value (INR)',
      'Published Date',
      'Risk Score',
      'Risk Band',
      'Red Flags',
    ];
    const rows = tenders.map((t) => [
      t.tender_id,
      t.ocid,
      t.title,
      t.buyer_name || 'N/A',
      t.category || 'N/A',
      t.estimated_value || 0,
      t.date_published || 'N/A',
      Math.round(t.risk_score || 0),
      parseRedFlags(t.red_flags).join('; ') || 'None',
    ]);
    exportToCsv('investigation_anomaly_queue.csv', headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              DETECT &bull; CASE TRIAGE
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Procurement Anomaly Triage Queue</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Prioritized operational queue of tenders scored and ranked by the calibrated forensic anomaly engine.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={tenders.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Export Triage Queue (CSV)</span>
        </button>
      </div>

      {/* Filter Matrix (URL Preserved) */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Filter by notice OCID, title, fiscal period, or department..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedRisk}
              onChange={(e) => handleRiskChange(e.target.value as any)}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="ALL">All Risk Bands</option>
              <option value="Critical">Critical Risk Only</option>
              <option value="High">High Risk Only</option>
              <option value="Medium">Medium Risk Only</option>
              <option value="Low">Low Risk Only</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="ALL">All Procurement Categories</option>
              <option value="Works">Works</option>
              <option value="Goods">Goods</option>
              <option value="Services">Services</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-2xs text-slate-500 pt-1">
          <span>
            Found <strong>{total.toLocaleString()}</strong> notice(s) matching criteria
          </span>
          {(searchQuery || selectedRisk !== 'ALL' || selectedCategory !== 'ALL' || buyerId) && (
            <button
              onClick={handleResetFilters}
              className="text-blue-600 hover:underline font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Active Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Main List */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
            <span className="text-xs">Prioritizing live anomaly notices...</span>
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-red-600 space-y-2">
            <ShieldAlert className="w-6 h-6 mx-auto" />
            <p className="text-xs font-semibold">{error?.message || 'Error loading anomaly queue'}</p>
            <button
              onClick={() => refetch()}
              className="px-3 py-1 bg-red-100 text-red-800 rounded text-xs font-bold"
            >
              Retry
            </button>
          </div>
        ) : tenders.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <h4 className="text-sm font-semibold text-slate-800">Queue Clear</h4>
            <p className="text-xs text-slate-500">No tenders match the specified risk criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Tender Notice &amp; OCID</th>
                  <th>Procuring Entity</th>
                  <th>Category</th>
                  <th>Estimated Value</th>
                  <th>Score &amp; Calibrated Band</th>
                  <th>Primary Risk Indicators</th>
                  <th>Investigate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenders.map((item) => {
                  const riskLevel = item.risk_band ? (item.risk_band.toUpperCase() as any) : 'LOW';
                  return (
                    <tr key={item.tender_id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="max-w-xs">
                        <Link
                          href={`/procurement/contracts/${item.tender_id}`}
                          className="font-bold text-xs text-slate-900 hover:text-blue-700 block line-clamp-1"
                        >
                          {item.title}
                        </Link>
                        <span className="text-2xs text-slate-400 font-mono">{item.ocid}</span>
                      </td>
                      <td className="text-xs text-slate-700 max-w-xs truncate">
                        {item.buyer_name || 'Procuring Authority'}
                      </td>
                      <td>
                        <span className="text-2xs bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                          {item.category || 'Works'}
                        </span>
                      </td>
                      <td className="font-mono text-xs font-bold text-slate-800">
                        ₹{((item.estimated_value || 0) / 100000).toFixed(2)} L
                      </td>
                      <td>
                        <RiskBadge score={Math.round(item.risk_score || 0)} level={riskLevel} size="sm" />
                      </td>
                      <td className="max-w-xs">
                        <div className="flex flex-wrap gap-1">
                          {parseRedFlags(item.red_flags).slice(0, 2).map((flag) => (
                            <span
                              key={flag}
                              className="text-3xs font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 truncate max-w-[160px]"
                            >
                              {flag}
                            </span>
                          ))}
                          {parseRedFlags(item.red_flags).length === 0 && (
                            <span className="text-2xs text-slate-400 italic">Procedural baseline</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <Link
                          href={`/procurement/contracts/${item.tender_id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors shadow-2xs"
                        >
                          <span>Review &rarr;</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!isLoading && !isError && totalPages > 1 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              Page <strong>{page}</strong> of <strong>{totalPages.toLocaleString()}</strong> ({total.toLocaleString()} notices)
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="px-3 py-1 bg-white border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1 bg-white border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function InvestigationQueuePage() {
  return (
    <Suspense
      fallback={
        <div className="p-16 flex flex-col items-center justify-center space-y-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-slate-700" />
          <span className="text-xs font-semibold">Loading inquiry queue...</span>
        </div>
      }
    >
      <InvestigationQueueContent />
    </Suspense>
  );
}
