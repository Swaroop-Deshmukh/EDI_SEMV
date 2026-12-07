'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Landmark, ArrowRight, Search, ShieldAlert, Loader2, ArrowLeft } from 'lucide-react';
import { useBuyers } from '@/api/hooks';

export default function BuyersPage() {
  const [searchFilter, setSearchFilter] = useState('');
  const { data: buyersData, isLoading, isError } = useBuyers({
    page_size: 100,
    search: searchFilter.trim() || undefined,
  });

  const buyers = buyersData?.items || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              REFERENCE &bull; PROCURING AUTHORITIES
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Procuring Departments &amp; Buying Authorities</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Aggregate anomaly rates and portfolio risk surveillance profiles across 101 state procuring authorities.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/investigations/queue"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
            <span>Open Anomaly Queue</span>
          </Link>
        </div>
      </div>

      {/* Search Input */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          placeholder="Filter procuring departments by name (e.g. Public Works, Health, Tourism)..."
          className="w-full text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
        />
        {searchFilter && (
          <button
            onClick={() => setSearchFilter('')}
            className="text-2xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 flex flex-col items-center justify-center text-slate-500 space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-slate-700" />
            <span className="text-xs font-medium">Loading buying entities from database...</span>
          </div>
        ) : buyers.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            No procuring authorities found matching your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Procuring Department</th>
                  <th>Total Notices</th>
                  <th>Elevated Anomalies</th>
                  <th>Mean Risk Score</th>
                  <th>Sanction Volume</th>
                  <th>Triage Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {buyers.map((b) => {
                  // high_risk_tenders already counts High and Critical bands.
                  const elevatedCount = b.stats.high_risk_tenders || 0;
                  const volumeCr = ((b.stats.total_estimated_value || 0) / 10000000).toFixed(1);
                  const meanScore = Math.round(b.stats.avg_risk_score || 0);

                  return (
                    <tr key={b.buyer_id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="font-semibold text-xs text-slate-900 max-w-xs truncate">
                        {b.buyer_name}
                      </td>
                      <td className="font-mono text-xs text-slate-800">
                        {b.stats.total_tenders.toLocaleString()}
                      </td>
                      <td className="font-mono text-xs font-bold text-red-700">
                        {elevatedCount > 0 ? (
                          <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 px-2 py-0.5 rounded border border-red-200">
                            {elevatedCount} elevated
                          </span>
                        ) : (
                          <span className="text-slate-400 font-normal">0 flagged</span>
                        )}
                      </td>
                      <td className="font-mono text-xs text-slate-700">
                        <span className="bg-slate-100 px-2 py-0.5 rounded">
                          {meanScore}/100
                        </span>
                      </td>
                      <td className="font-mono text-xs font-semibold text-slate-900">
                        ₹{volumeCr} Cr
                      </td>
                      <td>
                        <Link
                          href={`/investigations/queue?buyer_id=${b.buyer_id}&search=${encodeURIComponent(b.buyer_name)}`}
                          className="inline-flex items-center gap-1 text-2xs font-bold text-blue-700 hover:text-blue-900 hover:underline"
                        >
                          <span>Filter Queue</span>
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
      </div>
    </div>
  );
}
