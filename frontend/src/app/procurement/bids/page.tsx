'use client';

import React from 'react';
import Link from 'next/link';
import { Gavel, ArrowRight, Loader2, ShieldAlert } from 'lucide-react';
import { useTenders } from '@/api/hooks';

export default function BidsPage() {
  const { data: tendersData, isLoading } = useTenders({
    page_size: 25,
    sort_by: 'risk_score',
    sort_order: 'desc',
  });

  const tenders = tendersData?.items || [];

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            BID SURVEILLANCE
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">Bid Participation & Competition Surveillance</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Surveillance of tender participation counts, sole participant notices, and competition indicators across 34,232 notices.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
            <span className="text-xs">Loading live bid submissions...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Tender Notice</th>
                  <th>Procuring Authority</th>
                  <th>Participants Count</th>
                  <th>Estimated Value</th>
                  <th>Risk Band</th>
                  <th>Surveillance Signal</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenders.map((t) => {
                  const soleParticipant = (t.number_of_tenderers ?? 1) <= 1;
                  return (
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
                        <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${soleParticipant ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-slate-100 text-slate-700'}`}>
                          {t.number_of_tenderers ?? 1} Participant(s)
                        </span>
                      </td>
                      <td className="font-mono text-xs font-bold text-slate-800">
                        ₹{((t.estimated_value || 0) / 100000).toFixed(1)} L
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
                        {soleParticipant ? (
                          <span className="text-2xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 text-amber-600" />
                            Single Bidder Pattern
                          </span>
                        ) : (
                          <span className="text-2xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            Multi-Bid Competition
                          </span>
                        )}
                      </td>
                      <td>
                        <Link
                          href={`/procurement/contracts/${t.tender_id}`}
                          className="text-xs font-semibold text-slate-900 hover:underline inline-flex items-center gap-1"
                        >
                          Audit &rarr;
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
