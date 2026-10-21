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
  ListFilter,
  CheckCircle2,
  Milestone,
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
          href="/procurement/contracts"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md"
        >
          &larr; Back to Tenders Registry
        </Link>
      </div>
    );
  }

  const riskLevel = tender.risk_band ? (tender.risk_band.toUpperCase() as any) : 'LOW';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/procurement/contracts"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Tenders Registry</span>
        </Link>

        <Link
          href={`/investigations/create-case?tender_id=${tender.tender_id}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md shadow-xs transition-colors"
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Initiate Investigation Case</span>
        </Link>
      </div>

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
              Source ID: {tender.source_tender_id} • Internal UUID: {tender.tender_id}
            </p>
          </div>

          <div className="text-right font-mono">
            <div className="text-2xs text-slate-400 uppercase">Estimated Sanction Value</div>
            <div className="text-xl font-bold text-slate-900">
              ₹{((tender.estimated_value || 0) / 100000).toFixed(2)} Lakhs
            </div>
          </div>
        </div>

        {tender.description && (
          <div className="text-xs text-slate-700 bg-slate-50 p-3.5 rounded border border-slate-200 leading-relaxed">
            <strong className="block text-2xs font-bold uppercase text-slate-500 mb-1">Notice Scope of Work</strong>
            {tender.description}
          </div>
        )}

        {/* Notice Metadata Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Procuring Entity</span>
            <div className="font-semibold text-slate-900">{tender.buyer_name || 'Procuring Authority'}</div>
            <div className="text-3xs text-slate-500 font-mono">ID: {tender.buyer_id || 'N/A'}</div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Category & Method</span>
            <div className="font-semibold text-slate-900">
              {tender.category || 'Works'} ({tender.procurement_method || 'open'})
            </div>
            <div className="text-3xs text-slate-500">Contract Type: {tender.contract_type || 'Item Rate'}</div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Key Dates</span>
            <div className="font-semibold text-slate-900">
              Pub: {tender.date_published ? tender.date_published.substring(0, 10) : 'N/A'}
            </div>
            <div className="text-3xs text-slate-500">
              Opening: {tender.bid_opening_date ? tender.bid_opening_date.substring(0, 10) : 'N/A'}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
            <span className="text-2xs font-mono text-slate-400 uppercase block">Competition Metric</span>
            <div className="font-semibold text-slate-900">
              {tender.number_of_tenderers ?? 1} Participant(s)
            </div>
            <div className="text-3xs text-slate-500">Duration: {tender.duration_days || 14} Days</div>
          </div>
        </div>

        {/* Forensic Anomaly Breakdown */}
        {tender.score && (
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center justify-between">
              <span>Calibrated Risk Engine Score Composition</span>
              <span className="text-2xs font-mono text-slate-500">Model: {tender.score.model_version}</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 bg-white rounded border border-slate-200">
                <span className="text-2xs text-slate-500 block">Procedural Rules</span>
                <span className="font-mono font-bold text-slate-900">
                  {Math.round(tender.score.rules_score || 0)}/100
                </span>
              </div>
              <div className="p-2.5 bg-white rounded border border-slate-200">
                <span className="text-2xs text-slate-500 block">Isolation Forest Anomaly</span>
                <span className="font-mono font-bold text-slate-900">
                  {Math.round(tender.score.ml_anomaly_score || 0)}/100
                </span>
              </div>
              <div className="p-2.5 bg-white rounded border border-slate-200">
                <span className="text-2xs text-slate-500 block">Timing Heuristics</span>
                <span className="font-mono font-bold text-slate-900">
                  {Math.round(tender.score.timing_score || 0)}/100
                </span>
              </div>
              <div className="p-2.5 bg-white rounded border border-slate-200">
                <span className="text-2xs text-slate-500 block">Forensic Value Analysis</span>
                <span className="font-mono font-bold text-slate-900">
                  {Math.round(tender.score.forensic_score || 0)}/100
                </span>
              </div>
            </div>
          </div>
        )}

        {/* SHAP Explanation Drivers */}
        {tender.drivers && tender.drivers.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Top SHAP Anomaly Feature Drivers
            </h4>
            <div className="space-y-2">
              {tender.drivers.map((d) => {
                const isIncrease = d.direction === 'increases_risk';
                const pct = Math.min(100, Math.max(10, Math.round(d.magnitude * 100)));
                return (
                  <div key={d.feature_name} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          #{d.rank} {d.display_name}
                        </span>
                        <span className="text-2xs font-mono text-slate-400">({d.feature_name})</span>
                      </div>
                      <span className={`text-2xs font-bold px-2 py-0.5 rounded ${
                        isIncrease ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {isIncrease ? 'Elevates Risk' : 'Reduces Risk'}
                      </span>
                    </div>

                    <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isIncrease ? 'bg-red-500' : 'bg-emerald-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Line Items Table */}
        {tender.items && tender.items.length > 0 && (
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Procured Line Items ({tender.items.length})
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
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Project Milestones ({tender.milestones.length})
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
