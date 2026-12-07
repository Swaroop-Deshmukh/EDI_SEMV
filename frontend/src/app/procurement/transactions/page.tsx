'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { FileSpreadsheet, Search, ArrowRight, Download, Loader2 } from 'lucide-react';
import { useTenders } from '@/api/hooks';
import { exportToCsv } from '@/utils/export';

export default function TransactionsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data: tendersData, isLoading } = useTenders({
    search: search.trim() || undefined,
    page,
    page_size: 25,
    sort_by: 'date_published',
    sort_order: 'desc',
  });

  const tenders = tendersData?.items || [];
  const totalPages = tendersData?.total_pages || 1;
  const total = tendersData?.total || 0;

  const handleExportCsv = () => {
    const headers = ['Tender ID', 'OCID', 'Title', 'Buyer', 'Category', 'Value (INR)', 'Published Date', 'Risk Score', 'Risk Band'];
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
    ]);
    exportToCsv('procurement_transactions_log.csv', headers, rows);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              PROCUREMENT MASTER
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Procurement Transactions Log</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Full transaction records across 34,232 processed tenders with calibrated risk classification.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={tenders.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" />
          <span>Export Current View (CSV)</span>
        </button>
      </div>

      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by tender ID, title, or procuring dept..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
          />
        </div>
        <div className="text-2xs text-slate-500 font-mono">
          Showing {tenders.length} of {total.toLocaleString()} transactions
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
            <span className="text-xs">Loading live transaction logs...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Tender Notice</th>
                  <th>Procuring Authority</th>
                  <th>Category</th>
                  <th>Estimated Value</th>
                  <th>Published Date</th>
                  <th>Risk Band</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenders.map((t) => (
                  <tr key={t.tender_id} className="hover:bg-slate-50/80">
                    <td className="max-w-xs">
                      <Link
                        href={`/procurement/contracts/${t.tender_id}`}
                        className="font-bold text-xs text-slate-900 hover:text-blue-700 block line-clamp-1"
                      >
                        {t.title}
                      </Link>
                      <span className="text-2xs text-slate-400 font-mono">{t.ocid}</span>
                    </td>
                    <td className="text-xs text-slate-700 max-w-xs truncate">{t.buyer_name || 'Procuring Authority'}</td>
                    <td>
                      <span className="text-2xs bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                        {t.category || 'Works'}
                      </span>
                    </td>
                    <td className="font-mono text-xs font-bold text-slate-800">
                      ₹{((t.estimated_value || 0) / 100000).toFixed(2)} Lakhs
                    </td>
                    <td className="font-mono text-xs text-slate-600">
                      {t.date_published ? t.date_published.substring(0, 10) : 'N/A'}
                    </td>
                    <td>
                      <span className={`text-2xs font-semibold px-2 py-0.5 rounded ${
                        t.risk_band === 'Critical' ? 'bg-red-100 text-red-800' :
                        t.risk_band === 'High' ? 'bg-amber-100 text-amber-800' :
                        t.risk_band === 'Medium' ? 'bg-blue-100 text-blue-800' :
                        'bg-emerald-100 text-emerald-800'
                      }`}>
                        {t.risk_band || 'Low'}
                      </span>
                    </td>
                    <td>
                      <Link
                        href={`/procurement/contracts/${t.tender_id}`}
                        className="text-xs font-semibold text-slate-900 hover:underline"
                      >
                        Audit &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <div>Page {page} of {totalPages}</div>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
