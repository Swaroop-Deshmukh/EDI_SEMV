'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { FileText, ArrowRight, Download, Search, Filter, ShieldAlert, RefreshCw, Loader2 } from 'lucide-react';
import { useTenders } from '@/api/hooks';
import { RiskBand } from '@/api/types';
import { RiskBadge } from '@/components/common/RiskBadge';
import { exportToCsv } from '@/utils/export';
import { parseRedFlags } from '@/utils/adapters';

export default function ContractsListPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('');
  const [riskBand, setRiskBand] = useState<RiskBand | ''>('');
  const [sortBy, setSortBy] = useState<'risk_score' | 'date_published' | 'estimated_value'>('risk_score');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const {
    data: tendersData,
    isLoading,
    isError,
    error,
    refetch,
  } = useTenders({
    search: search.trim() || undefined,
    category: category || undefined,
    risk_band: riskBand || undefined,
    sort_by: sortBy,
    sort_order: 'desc',
    page,
    page_size: pageSize,
  });

  const tenders = tendersData?.items || [];
  const total = tendersData?.total || 0;
  const totalPages = tendersData?.total_pages || 1;

  const handleExportCsv = () => {
    const headers = ['Tender ID', 'OCID', 'Title', 'Buyer', 'Category', 'Value (INR)', 'Published Date', 'Risk Score', 'Risk Band', 'Flags Count'];
    const rows = tenders.map((t) => [
      t.tender_id,
      t.ocid,
      t.title,
      t.buyer_name || 'N/A',
      t.category || 'N/A',
      t.estimated_value || 0,
      t.date_published || 'N/A',
      Math.round(t.risk_score || 0),
      t.risk_band || 'Low',
      parseRedFlags(t.red_flags).length,
    ]);
    exportToCsv('procurement_tenders_registry.csv', headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              TENDERS REGISTRY
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Assam Public Procurement Notices</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Official repository of 34,232 public procurement notices with calibrated ML anomaly indicators.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={tenders.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Export Current Page (CSV)</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by tender title, OCID, or authority..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="">All Categories</option>
              <option value="Works">Works</option>
              <option value="Goods">Goods</option>
              <option value="Services">Services</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={riskBand}
              onChange={(e) => {
                setRiskBand(e.target.value as any);
                setPage(1);
              }}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="">All Risk Bands</option>
              <option value="Critical">Critical Risk</option>
              <option value="High">High Risk</option>
              <option value="Medium">Medium Risk</option>
              <option value="Low">Low Risk</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as any);
                setPage(1);
              }}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="risk_score">Highest Risk Score</option>
              <option value="date_published">Most Recent</option>
              <option value="estimated_value">Highest Value</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-2xs text-slate-500 pt-1">
          <span>Found {total.toLocaleString()} matching notices</span>
          {(search || category || riskBand) && (
            <button
              onClick={() => {
                setSearch('');
                setCategory('');
                setRiskBand('');
                setPage(1);
              }}
              className="text-blue-600 hover:underline font-semibold"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-3 animate-pulse">
              <div className="flex justify-between items-center">
                <div className="h-4 bg-slate-200 rounded w-28" />
                <div className="h-4 bg-slate-200 rounded w-16" />
              </div>
              <div className="h-5 bg-slate-200 rounded w-3/4" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
              <div className="h-16 bg-slate-50 rounded border border-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
          <h4 className="text-sm font-bold text-red-900">Unable to Load Tenders Registry</h4>
          <p className="text-xs text-red-700 max-w-md mx-auto">
            {error?.message || 'Failed to communicate with procurement database.'}
          </p>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Request</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && tenders.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-slate-500 space-y-3">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <h4 className="text-sm font-bold text-slate-800">No Matching Tender Notices Found</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Try adjusting search keywords, clearing category filters, or selecting a broader risk band.
          </p>
          <button
            onClick={() => {
              setSearch('');
              setCategory('');
              setRiskBand('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* Tenders Grid */}
      {!isLoading && !isError && tenders.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tenders.map((c) => {
            const riskLevel = c.risk_band ? (c.risk_band.toUpperCase() as any) : 'LOW';
            return (
              <div
                key={c.tender_id}
                className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 mb-2">
                    <span className="font-mono text-2xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded truncate max-w-[200px]">
                      {c.ocid}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <RiskBadge score={Math.round(c.risk_score || 0)} level={riskLevel} />
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{c.title}</h3>
                  <p className="text-2xs font-mono text-slate-400 mt-0.5">
                    Published: {c.date_published ? c.date_published.substring(0, 10) : 'N/A'}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-2xs bg-slate-50 p-2.5 rounded border border-slate-100">
                    <div>
                      <span className="text-slate-400 block">Category:</span>
                      <span className="font-semibold text-slate-800">{c.category || 'Works'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Estimated Value:</span>
                      <span className="font-mono font-bold text-slate-900">
                        ₹{((c.estimated_value || 0) / 100000).toFixed(2)} Lakhs
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Procuring Entity:</span>
                      <span className="font-medium text-slate-700 truncate block">
                        {c.buyer_name || 'Procuring Authority'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Participants:</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {c.number_of_tenderers ?? 1} Tenderer(s)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    href={`/procurement/contracts/${c.tender_id}`}
                    className="text-2xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    View Details & Items
                  </Link>
                  <Link
                    href={`/investigations/create-case?tender_id=${c.tender_id}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-xs"
                  >
                    <span>Investigate</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      {!isLoading && !isError && totalPages > 1 && (
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between text-xs text-slate-600">
          <div>
            Showing Page <strong>{page}</strong> of <strong>{totalPages.toLocaleString()}</strong> ({total.toLocaleString()} total notices)
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-semibold text-slate-700 disabled:opacity-40 transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-semibold text-slate-700 disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
