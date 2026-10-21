'use client';

import React, { useState } from 'react';
import Link from 'next/link';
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
import { RiskBand } from '@/api/types';
import { RiskBadge } from '@/components/common/RiskBadge';
import { exportToCsv } from '@/utils/export';

export default function InvestigationQueuePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRisk, setSelectedRisk] = useState<RiskBand | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const {
    data: tendersData,
    isLoading,
    isError,
    error,
    refetch,
  } = useTenders({
    search: searchQuery.trim() || undefined,
    risk_band: selectedRisk === 'ALL' ? undefined : selectedRisk,
    category: selectedCategory === 'ALL' ? undefined : selectedCategory,
    sort_by: 'risk_score',
    sort_order: 'desc',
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
      t.risk_band || 'Low',
      (t.red_flags || []).join('; '),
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
              CASE TRIAGE
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Procurement Anomaly Triage Queue</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Prioritized operational queue of tenders flagged with elevated anomaly indicators across 34,232 notices.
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

      {/* Filter Matrix */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by notice OCID, title, or procuring department..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedRisk}
              onChange={(e) => {
                setSelectedRisk(e.target.value as any);
                setPage(1);
              }}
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
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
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
          <span>Found {total.toLocaleString()} flagged notice(s)</span>
          {(searchQuery || selectedRisk !== 'ALL' || selectedCategory !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedRisk('ALL');
                setSelectedCategory('ALL');
                setPage(1);
              }}
              className="text-blue-600 hover:underline font-semibold"
            >
              Reset Filters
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
                  <th>Tender Notice & OCID</th>
                  <th>Procuring Entity</th>
                  <th>Category</th>
                  <th>Estimated Value</th>
                  <th>Calibrated Score</th>
                  <th>Risk Band</th>
                  <th>Primary Indicators</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenders.map((item) => {
                  const riskLevel = item.risk_band ? (item.risk_band.toUpperCase() as any) : 'LOW';
                  return (
                    <tr key={item.tender_id} className="hover:bg-slate-50/80">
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
                      <td>
                        <span className={`text-2xs font-semibold px-2 py-0.5 rounded ${
                          item.risk_band === 'Critical' ? 'bg-red-100 text-red-800' :
                          item.risk_band === 'High' ? 'bg-amber-100 text-amber-800' :
                          item.risk_band === 'Medium' ? 'bg-blue-100 text-blue-800' :
                          'bg-emerald-100 text-emerald-800'
                        }`}>
                          {item.risk_band || 'Low'}
                        </span>
                      </td>
                      <td className="max-w-xs">
                        <div className="flex flex-wrap gap-1">
                          {(item.red_flags || []).slice(0, 2).map((flag) => (
                            <span
                              key={flag}
                              className="text-3xs font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 truncate max-w-[160px]"
                            >
                              {flag}
                            </span>
                          ))}
                          {(!item.red_flags || item.red_flags.length === 0) && (
                            <span className="text-2xs text-slate-400 italic">Procedural baseline</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <Link
                          href={`/investigations/create-case?tender_id=${item.tender_id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors shadow-2xs"
                        >
                          <span>Open Case</span>
                          <ArrowRight className="w-3 h-3" />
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
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1 bg-white border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
