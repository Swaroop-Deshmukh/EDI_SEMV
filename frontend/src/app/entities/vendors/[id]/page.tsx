'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Building2, Loader2, FileText } from 'lucide-react';
import { useVendor } from '@/api/hooks';
import { ApiError } from '@/api/client';
import { formatInrCrore, formatMoney } from '@/utils/format';

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="p-4 bg-white border border-slate-200 rounded-lg shadow-2xs">
      <span className="text-2xs font-semibold text-slate-500 uppercase block">{label}</span>
      <span className="text-base font-bold text-slate-900 mt-1 block font-mono">{value}</span>
      {hint && <span className="text-2xs text-slate-500 mt-1 block">{hint}</span>}
    </div>
  );
}

export default function VendorProfilePage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { data: vendor, isLoading, error } = useVendor(id);

  const back = (
    <Link
      href="/entities/vendors"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
    >
      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Back to Vendor Registry</span>
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        {back}
        <div className="p-16 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-500" aria-label="Loading vendor" />
        </div>
      </div>
    );
  }

  if (error || !vendor) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="space-y-5">
        {back}
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-600">
          {notFound ? 'This vendor does not exist.' : 'Could not load this vendor from the API.'}
        </div>
      </div>
    );
  }

  const s = vendor.stats;

  return (
    <div className="space-y-5">
      {back}

      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex items-start gap-4">
        <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
          <Building2 className="w-5 h-5 text-slate-600" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{vendor.vendor_name}</h2>
          {vendor.raw_name !== vendor.vendor_name && (
            <p className="text-xs text-slate-500">As recorded: {vendor.raw_name}</p>
          )}
          <div className="flex flex-wrap gap-2 mt-2 text-2xs">
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{vendor.country || 'Country unknown'}</span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">Source: {vendor.source}</span>
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              Name match confidence: {Math.round(vendor.match_confidence * 100)}%
            </span>
            {vendor.tax_id && (
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">Tax ID: {vendor.tax_id}</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Awards" value={s.total_awards.toLocaleString('en-IN')} />
        <Stat label="Awarded value" value={formatInrCrore(s.total_award_value_inr)} hint="Converted from USD" />
        <Stat
          label="Linked Assam tenders"
          value={s.linked_tenders}
          hint="Awards matched to a scored tender notice"
        />
        <Stat
          label="Active period"
          value={s.first_award_date ? `${s.first_award_date.slice(0, 4)}–${(s.last_award_date ?? '').slice(0, 4)}` : '—'}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <FileText className="w-4 h-4 text-slate-500" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900">Contract awards</h3>
          {vendor.awards_truncated && (
            <span className="text-2xs text-slate-500">(showing the {vendor.awards.length} most recent)</span>
          )}
        </div>
        {vendor.awards.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No awards recorded for this vendor.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Contract</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">INR</th>
                  <th>Linked tender</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendor.awards.map((a) => (
                  <tr key={a.award_id}>
                    <td className="font-mono text-2xs text-slate-600 whitespace-nowrap">{a.award_date ?? '—'}</td>
                    <td className="max-w-md">
                      <div className="text-xs text-slate-900 line-clamp-2">{a.contract_description || 'No description'}</div>
                      {a.award_reference && (
                        <div className="text-2xs text-slate-400 font-mono truncate">{a.award_reference}</div>
                      )}
                    </td>
                    <td className="font-mono text-xs text-slate-700 text-right whitespace-nowrap">
                      {formatMoney(a.award_amount, a.currency)}
                    </td>
                    <td className="font-mono text-xs font-semibold text-slate-900 text-right whitespace-nowrap">
                      {formatInrCrore(a.award_amount_inr)}
                    </td>
                    <td className="text-xs">
                      {a.tender_id ? (
                        <Link
                          href={`/procurement/contracts/${a.tender_id}`}
                          className="text-blue-700 hover:underline font-semibold"
                          title={a.tender_title ?? undefined}
                        >
                          View tender
                          {a.match_type && <span className="text-slate-400 font-normal"> ({a.match_type})</span>}
                        </Link>
                      ) : (
                        <span className="text-slate-400">Not linked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
