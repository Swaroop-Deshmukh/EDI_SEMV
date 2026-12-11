'use client';

import React, { Suspense, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Download, RotateCcw, Loader2, ShieldAlert } from 'lucide-react';
import { useTenders } from '@/api/hooks';
import { RiskBand, TendersFilterParams } from '@/api/types';
import { RiskBadge } from '@/components/common/RiskBadge';
import { exportToCsv } from '@/utils/export';
import { parseRedFlags } from '@/utils/adapters';
import { formatInrCrore } from '@/utils/format';

function ProcurementRecordsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [, startTransition] = useTransition();

  const riskBand = (searchParams.get('risk_band') as RiskBand | null) || '';
  const category = searchParams.get('category') || '';
  const stage = searchParams.get('stage') || '';
  const buyerId = searchParams.get('buyer_id') || undefined;
  const urlSearch = searchParams.get('search') || '';
  const sortBy = (searchParams.get('sort_by') as TendersFilterParams['sort_by']) || 'risk_score';
  const sortOrder = (searchParams.get('sort_order') as TendersFilterParams['sort_order']) || 'desc';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const pageSize = 15;

  const [searchInput, setSearchInput] = useState(urlSearch);

  const updateUrl = (updates: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v === undefined || v === '' || v === null) params.delete(k);
      else params.set(k, String(v));
    });
    startTransition(() => {
      router.replace(`/procurement/contracts?${params.toString()}`);
    });
  };

  const { data: tendersData, isLoading, isError, error } = useTenders({
    search: urlSearch || undefined,
    risk_band: (riskBand as RiskBand) || undefined,
    category: category || undefined,
    stage: stage || undefined,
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
      'Title',
      'Department',
      'Category',
      'Method',
      'Stage',
      'Estimated Value (INR)',
      'Bidders',
      'Published Date',
      'Risk Score',
      'Risk Band',
      'Flags',
    ];
    const rows = tenders.map((t) => [
      t.tender_id,
      t.ocid,
      t.title,
      t.buyer_name || 'N/A',
      t.category || 'N/A',
      t.procurement_method || 'N/A',
      t.stage || 'N/A',
      t.estimated_value !== null && t.estimated_value !== undefined ? t.estimated_value : 'N/A',
      t.number_of_tenderers !== null && t.number_of_tenderers !== undefined ? t.number_of_tenderers : 'N/A',
      t.date_published ? t.date_published.substring(0, 10) : 'N/A',
      t.risk_score !== null && t.risk_score !== undefined ? Number(t.risk_score).toFixed(1) : 'Not Scored',
      t.risk_band || 'Not Scored',
      parseRedFlags(t.red_flags).join('; ') || 'None',
    ]);
    exportToCsv('procurement_records.csv', headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Procurement Records &amp; Triage Queue
          </span>
          <h1 className="text-lg font-bold text-slate-900 mt-1">Public Procurement Notices &amp; Bid Participation</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Search tenders, filter by risk band or department, inspect bidder counts, and open full Risk Analysis.
            Note: monetary values below are estimated tender values from notice filings, not disbursed payments.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          disabled={tenders.length === 0}
          className="btn btn-ghost shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export View (CSV)
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <form
            className="md:col-span-5 relative flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateUrl({ search: searchInput.trim(), page: 1 });
            }}
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, OCID, or authority..."
                className="field pl-9"
              />
            </div>
            <button type="submit" className="btn btn-primary px-3">
              Search
            </button>
          </form>

          <div className="md:col-span-2">
            <select
              value={riskBand}
              onChange={(e) => updateUrl({ risk_band: e.target.value, page: 1 })}
              aria-label="Filter by risk band"
              className="field"
            >
              <option value="">All Risk Bands</option>
              <option value="Critical">Critical (75+)</option>
              <option value="High">High (55–74.9)</option>
              <option value="Medium">Medium (30–54.9)</option>
              <option value="Low">Low (&lt;30)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={category}
              onChange={(e) => updateUrl({ category: e.target.value, page: 1 })}
              aria-label="Filter by category"
              className="field"
            >
              <option value="">All Categories</option>
              <option value="Works">Works</option>
              <option value="Goods">Goods</option>
              <option value="Services">Services</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => updateUrl({ sort_by: e.target.value, page: 1 })}
              aria-label="Sort records by"
              className="field"
            >
              <option value="risk_score">Sort: Risk Score</option>
              <option value="estimated_value">Sort: Estimated Value</option>
              <option value="date_published">Sort: Published Date</option>
              <option value="title">Sort: Title</option>
            </select>
          </div>

          <div className="md:col-span-1 flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                router.replace('/procurement/contracts');
              }}
              className="btn btn-ghost w-full px-2"
              title="Reset filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
          <span>
            Showing <strong className="text-slate-800">{tenders.length}</strong> of{' '}
            <strong className="text-slate-800">{total.toLocaleString('en-IN')}</strong> records
            {buyerId ? ' (filtered by selected department)' : ''}
          </span>
          <span>
            Page {page} of {totalPages}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex flex-col items-center text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F3264] mb-2" />
            <span className="text-xs">Loading procurement records...</span>
          </div>
        ) : isError ? (
          <div className="p-10 text-center text-xs text-red-700">
            Failed to load records: {error?.message}
          </div>
        ) : tenders.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No procurement records match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Notice &amp; OCID</th>
                  <th>Procuring Department</th>
                  <th>Category / Stage</th>
                  <th className="text-right">Estimated Value</th>
                  <th className="text-center">Bidders</th>
                  <th>Risk Score</th>
                  <th>Flags</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenders.map((t) => {
                  const flags = parseRedFlags(t.red_flags);
                  const bidders = t.number_of_tenderers;
                  const stageLower = (t.stage || '').toLowerCase();
                  const isPostOpening = ['award', 'contract', 'complete', 'evaluation', 'implementation'].includes(stageLower);
                  const singleBidder = bidders !== null && bidders !== undefined && bidders <= 1 && isPostOpening;

                  return (
                    <tr key={t.tender_id} className="hover:bg-slate-50">
                      <td className="max-w-xs">
                        <Link
                          href={`/procurement/contracts/${t.tender_id}`}
                          className="font-semibold text-xs text-[#0F3264] hover:underline line-clamp-1"
                        >
                          {t.title}
                        </Link>
                        <div className="font-mono text-[10px] text-slate-400">
                          {t.ocid} · {t.date_published ? t.date_published.substring(0, 10) : 'Date N/A'}
                        </div>
                      </td>
                      <td className="text-xs text-slate-700 max-w-[180px] truncate">{t.buyer_name || '—'}</td>
                      <td className="text-xs">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                          {t.category || 'Unclassified'}
                        </span>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {t.procurement_method || 'Unknown'} · {t.stage || 'Unknown'}
                        </div>
                      </td>
                      <td className="text-right font-mono text-xs text-slate-800 whitespace-nowrap">
                        {formatInrCrore(t.estimated_value, 2)}
                      </td>
                      <td className="text-center text-xs">
                        {bidders === null || bidders === undefined ? (
                          <span className="text-slate-400 text-[11px]">Not Recorded</span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                              singleBidder ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {singleBidder && <ShieldAlert className="h-3 w-3 text-amber-600" />}
                            {bidders}
                          </span>
                        )}
                      </td>
                      <td>
                        {t.risk_score !== null && t.risk_score !== undefined ? (
                          <RiskBadge score={t.risk_score} level={t.risk_band || 'LOW'} size="sm" />
                        ) : (
                          <span className="text-[11px] text-slate-400">Not Scored</span>
                        )}
                      </td>
                      <td className="text-xs font-mono text-slate-600">
                        {flags.length > 0 ? `${flags.length} flag(s)` : 'None'}
                      </td>
                      <td>
                        <Link
                          href={`/procurement/contracts/${t.tender_id}`}
                          className="text-xs font-semibold text-[#0F3264] hover:underline whitespace-nowrap"
                        >
                          Analyze &rarr;
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button
            disabled={page <= 1}
            onClick={() => updateUrl({ page: page - 1 })}
            className="btn btn-ghost"
          >
            &larr; Previous
          </button>
          <span className="text-xs font-mono text-slate-600">
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => updateUrl({ page: page + 1 })}
            className="btn btn-ghost"
          >
            Next &rarr;
          </button>
        </div>
      )}
    </div>
  );
}

export default function ProcurementRecordsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Procurement Records...</div>}>
      <ProcurementRecordsContent />
    </Suspense>
  );
}
