'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  FileText,
  ArrowRight,
  Building2,
  Calendar,
  DollarSign,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  Briefcase,
  TrendingUp,
  Percent,
  Layers,
  Sparkles,
  Milestone as MilestoneIcon,
  ExternalLink,
} from 'lucide-react';
import { useTender } from '@/api/hooks';
import { RiskBadge } from '@/components/common/RiskBadge';

export default function ContractDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id as string);

  const { data: tender, isLoading, isError, error } = useTender(id);

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center text-slate-500 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-slate-700" />
        <span className="text-xs font-semibold">Loading live notice dossier from database...</span>
      </div>
    );
  }

  if (isError || !tender) {
    return (
      <div className="p-12 bg-white border border-slate-200 rounded-lg text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900">Notice Not Found</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {error?.message || `No tender record found for identifier: ${id}`}
        </p>
        <Link
          href="/investigations/queue"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md"
        >
          &larr; Back to Anomaly Queue
        </Link>
      </div>
    );
  }

  const riskLevel = tender.risk_band ? (tender.risk_band.toUpperCase() as any) : 'LOW';
  const rawDrivers = tender.drivers || [];
  const topDrivers = rawDrivers.slice(0, 3);

  // Friendly plain-language translations for forensic feature drivers
  const getPlainLanguageExplanation = (featureText: string, direction: string): string => {
    const fn = (featureText || '').toLowerCase();
    const isElevates = direction?.includes('increases') || direction === 'increases_risk';

    if ((fn.includes('single_bidder') && fn.includes('high_value')) || fn.includes('high value') || fn.includes('high-value')) {
      return 'High-value sanction (> ₹1 Crore) processed with only a single participant submitted, eliminating competitive price discovery.';
    }
    if (fn.includes('single_bidder') || fn.includes('single bidder')) {
      return 'Notice finalized with only 1 participant, bypassing open competitive market pressure.';
    }
    if (fn.includes('threshold') || fn.includes('statutory')) {
      return 'Sanction estimate is clustered just under statutory financial delegation limits (potential contract splitting).';
    }
    if (fn.includes('submission') || fn.includes('window') || fn.includes('days')) {
      return 'Tender submission duration is significantly compressed compared to state procurement standards, restricting fair vendor access.';
    }
    if (fn.includes('benford')) {
      return 'Leading numeric digits of the sanction budget exhibit non-conforming Benford’s Law distribution anomalies.';
    }
    if (fn.includes('burst') || fn.includes('cluster') || fn.includes('temporal')) {
      return 'Multiple related works notices issued to the same department within an abnormally tight 48-hour temporal window.';
    }
    if (fn.includes('concentration')) {
      return 'Procuring entity shows extreme buyer-vendor concentration with repetitive sole awards.';
    }
    return isElevates
      ? 'Elevated statistical anomaly compared against peer department distributions.'
      : 'Procedural factor consistent with transparent competitive procurement standards.';
  };

  const peerPercentile = tender.peer_percentile ?? 50.0;
  const isElevatedPeerRisk = peerPercentile >= 75.0;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Next-Step Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/investigations/queue"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Triage Queue</span>
        </Link>

        <div className="flex items-center gap-2">
          {tender.active_case_id ? (
            <Link
              href={`/investigations/${tender.active_case_id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shadow-xs transition-colors"
            >
              <Briefcase className="w-4 h-4" />
              <span>View Active Case #{tender.active_case_id.substring(0, 8).toUpperCase()}</span>
            </Link>
          ) : (
            <Link
              href={`/investigations/create-case?tender_id=${tender.tender_id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md shadow-xs transition-colors"
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Open Investigation Case</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Dossier Header Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="font-mono text-xs font-bold bg-slate-100 text-slate-800 px-2.5 py-0.5 rounded">
                {tender.ocid}
              </span>
              <RiskBadge score={Math.round(tender.risk_score || 0)} level={riskLevel} />
              <span className="text-2xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                {tender.stage || 'Active Notice'}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">{tender.title}</h2>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Source ID: {tender.source_tender_id} &bull; Internal ID: {tender.tender_id}
            </p>
          </div>

          <div className="text-right font-mono">
            <div className="text-2xs text-slate-400 uppercase">Estimated Sanction Value</div>
            <div className="text-xl font-bold text-slate-900">
              ₹{((tender.estimated_value || 0) / 100000).toFixed(2)} Lakhs
            </div>
            <div className="text-3xs text-slate-500">
              (₹{((tender.estimated_value || 0) / 10000000).toFixed(3)} Crores)
            </div>
          </div>
        </div>

        {/* Peer Comparison Percentile Banner */}
        <div
          className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isElevatedPeerRisk
              ? 'bg-red-50/50 border-red-200 text-red-950'
              : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded bg-white shadow-2xs shrink-0 border border-slate-200">
              <Percent className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <div className="text-2xs font-mono font-bold uppercase tracking-wider text-slate-500">
                Peer Comparison Percentile &bull; {tender.category || 'Works'} Category
              </div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                Risk Percentile: Top {(100 - peerPercentile).toFixed(1)}% of Peer Contracts
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                This notice ranks higher in calibrated anomaly score than{' '}
                <strong>{peerPercentile}%</strong> of {tender.category || 'procurement'} tenders published across the state.
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span
              className={`inline-block px-2.5 py-1 rounded text-xs font-mono font-bold ${
                isElevatedPeerRisk
                  ? 'bg-red-100 text-red-800 border border-red-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}
            >
              {peerPercentile}th Percentile
            </span>
          </div>
        </div>

        {tender.description && (
          <div className="text-xs text-slate-700 bg-slate-50 p-3.5 rounded border border-slate-200 leading-relaxed">
            <strong className="block text-2xs font-bold uppercase text-slate-500 mb-1">
              Notice Scope of Work &amp; Specification
            </strong>
            {tender.description}
          </div>
        )}

        {/* Notice Metadata Grid (With Link to Buyer) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Procuring Entity</span>
            <Link
              href={`/entities/buyers?search=${encodeURIComponent(tender.buyer_name || '')}`}
              className="font-bold text-blue-700 hover:text-blue-900 hover:underline block truncate"
            >
              {tender.buyer_name || 'Procuring Authority'} &rarr;
            </Link>
            <div className="pt-1">
              <Link
                href={`/investigations/queue?buyer_id=${tender.buyer_id || ''}&search=${encodeURIComponent(tender.buyer_name || '')}`}
                className="text-3xs font-semibold text-slate-600 hover:underline flex items-center gap-1"
              >
                <span>Filter all tenders by this authority</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </Link>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Category &amp; Method</span>
            <div className="font-semibold text-slate-900">
              {tender.category || 'Works'} ({tender.procurement_method || 'open'})
            </div>
            <div className="text-3xs text-slate-500">Contract Type: {tender.contract_type || 'Item Rate'}</div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Key Submission Dates</span>
            <div className="font-semibold text-slate-900">
              Published: {tender.date_published ? tender.date_published.substring(0, 10) : 'N/A'}
            </div>
            <div className="text-3xs text-slate-500">
              Opening: {tender.bid_opening_date ? tender.bid_opening_date.substring(0, 10) : 'N/A'}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Competition Metric</span>
            <div className="font-semibold text-slate-900">
              {tender.number_of_tenderers ?? 1} Participant(s) Submitted
            </div>
            <div className="text-3xs text-slate-500">Duration: {tender.duration_days || 14} Days</div>
          </div>
        </div>

        {/* Top 3 SHAP Drivers in Plain Language */}
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Top 3 Anomaly Feature Drivers (Plain Language Explanation)</span>
            </h4>
            <span className="text-2xs font-mono text-slate-500">Explainable AI (SHAP TreeExplainer)</span>
          </div>

          {topDrivers.length === 0 ? (
            <p className="text-xs text-slate-500 italic p-3 bg-white rounded border border-slate-200">
              Standard procedural baseline with no anomalous outlier features identified.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topDrivers.map((d, idx) => {
                const isIncrease = d.direction?.includes('increases') || d.direction === 'increases_risk';
                const plainText = getPlainLanguageExplanation(
                  `${d.feature || ''} ${d.feature_name || ''} ${d.display_name || ''}`,
                  d.direction
                );

                return (
                  <div
                    key={d.driver_id || d.feature || idx}
                    className="p-3 bg-white rounded-lg border border-slate-200 space-y-1.5 text-xs shadow-2xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-2xs font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          #{d.rank}
                        </span>
                        <span className="font-bold text-slate-900">{d.feature_name || d.display_name || d.feature}</span>
                        {d.feature && d.feature !== d.feature_name && (
                          <span className="text-2xs font-mono text-slate-400">({d.feature})</span>
                        )}
                      </div>

                      <span
                        className={`text-3xs font-bold px-2 py-0.5 rounded shrink-0 ${
                          isIncrease
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isIncrease ? 'Elevates Anomaly Risk' : 'Reduces Anomaly Risk'} (Impact: +
                        {d.magnitude.toFixed(2)})
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 pl-6 border-l-2 border-slate-200">
                      {plainText}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Procured Line Items */}
        {tender.items && tender.items.length > 0 && (
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center justify-between">
              <span>Procured Line Items ({tender.items.length})</span>
              <span className="text-2xs text-slate-400">Original Notice Bill of Quantities</span>
            </h4>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left gov-table">
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>Classification</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Total Sanction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {tender.items.map((it) => (
                    <tr key={it.item_id}>
                      <td className="font-medium text-slate-900">{it.description || 'General Item'}</td>
                      <td className="font-mono text-2xs text-slate-500">{it.classification_code || 'N/A'}</td>
                      <td className="font-mono">{it.quantity ?? 1}</td>
                      <td className="font-mono">₹{(it.unit_price || 0).toLocaleString()}</td>
                      <td className="font-mono font-bold text-slate-900">
                        ₹{((it.total_price || 0) / 100000).toFixed(2)} L
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Milestones */}
        {tender.milestones && tender.milestones.length > 0 && (
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <MilestoneIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Project Milestones ({tender.milestones.length})</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {tender.milestones.map((m) => (
                <div key={m.milestone_id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between text-2xs">
                    <span className="font-bold text-slate-700">{m.type || 'Deliverable'}</span>
                    <span className="text-slate-400 font-mono">{m.due_date ? m.due_date.substring(0, 10) : 'TBD'}</span>
                  </div>
                  <div className="font-semibold text-slate-900">{m.title || 'Milestone Delivery'}</div>
                  <p className="text-2xs text-slate-500 line-clamp-2">{m.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
