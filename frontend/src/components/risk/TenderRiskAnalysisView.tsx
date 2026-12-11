'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Briefcase,
  Sparkles,
  FileCheck2,
  ExternalLink,
} from 'lucide-react';
import { useCreateInvestigation, useTender, useTenders } from '@/api/hooks';
import { apiClient } from '@/api/client';
import { RiskBadge } from '@/components/common/RiskBadge';
import { formatInrCrore, formatInrLakh, formatRiskScore } from '@/utils/format';
import { parseRedFlags } from '@/utils/adapters';

function CheckStatusBadge({ status }: { status: 'Flagged' | 'No Flag' | 'Insufficient Data' }) {
  if (status === 'Flagged') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800">
        <AlertCircle className="h-3 w-3" /> Flagged
      </span>
    );
  }
  if (status === 'No Flag') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> No Flag
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
      <HelpCircle className="h-3 w-3" /> Insufficient Data
    </span>
  );
}

export function TenderRiskAnalysisView({
  initialTenderId,
  showSelector = false,
}: {
  initialTenderId?: string;
  showSelector?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string>(initialTenderId || '');
  const [searchTerm, setSearchTerm] = useState('');

  const { data: listData } = useTenders(
    {
      search: searchTerm.trim() || undefined,
      page_size: 20,
      sort_by: 'risk_score',
      sort_order: 'desc',
    },
    { enabled: showSelector || !initialTenderId }
  );

  const activeTenderId = initialTenderId || selectedId || listData?.items?.[0]?.tender_id || '';
  const { data: tender, isLoading, isError, error, refetch } = useTender(activeTenderId);

  // Auditor feedback state
  const [disposition, setDisposition] = useState<'Confirmed Issue' | 'False Positive' | 'Needs Info'>('Needs Info');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Case creation state
  const createCase = useCreateInvestigation();
  const [caseMsg, setCaseMsg] = useState<string | null>(null);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tender || !reason.trim()) return;
    setFeedbackBusy(true);
    setFeedbackMsg(null);
    try {
      await apiClient.recordDisposition({
        tender_id: tender.tender_id,
        disposition,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      });
      setFeedbackMsg({ ok: true, text: `Recorded auditor disposition: ${disposition}` });
      setReason('');
      setNotes('');
    } catch (err: any) {
      setFeedbackMsg({ ok: false, text: err?.message || 'Failed to record disposition.' });
    } finally {
      setFeedbackBusy(false);
    }
  };

  const handleOpenCase = async () => {
    if (!tender) return;
    setCaseMsg(null);
    const priority =
      tender.risk_band === 'Critical' ? 'Urgent' : tender.risk_band === 'High' ? 'High' : tender.risk_band === 'Medium' ? 'Medium' : 'Low';
    try {
      const created = await createCase.mutateAsync({
        tender_id: tender.tender_id,
        title: `Audit Review: ${(tender.title || tender.ocid).slice(0, 140)}`,
        priority,
        summary: tender.score?.audit_explanation || `Opened from Risk Analysis (score ${formatRiskScore(tender.risk_score)}).`,
      });
      setCaseMsg(`Created case ${created.investigation_id.slice(0, 8).toUpperCase()}.`);
      refetch();
    } catch (err: any) {
      setCaseMsg(err?.message || 'Could not create investigation case.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar / Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link href="/procurement/contracts" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3264] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Procurement Records
        </Link>

        {showSelector && listData?.items && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter tender selector..."
              className="field w-48"
            />
            <select
              value={activeTenderId}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label="Select tender for risk analysis"
              className="field max-w-md"
            >
              {listData.items.map((item) => (
                <option key={item.tender_id} value={item.tender_id}>
                  [{item.risk_score != null ? item.risk_score.toFixed(1) : 'N/A'}] {item.ocid} — {item.title.slice(0, 55)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-14 flex flex-col items-center text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-[#0F3264] mb-2" />
          <span className="text-xs">Loading tender risk analysis...</span>
        </div>
      ) : isError || !tender ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center space-y-2">
          <ShieldAlert className="h-7 w-7 text-red-600 mx-auto" />
          <div className="text-sm font-bold text-slate-900">Unable to load tender record</div>
          <p className="text-xs text-slate-500">{error?.message || 'Select a tender from Procurement Records.'}</p>
        </div>
      ) : (
        <>
          {/* Summary Header */}
          <section className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">{tender.ocid}</span>
                  {tender.risk_score !== null && tender.risk_score !== undefined ? (
                    <RiskBadge score={tender.risk_score} level={tender.risk_band || 'LOW'} size="md" />
                  ) : (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Not Scored</span>
                  )}
                  <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                    Stage: {tender.stage || 'Unknown'}
                  </span>
                </div>
                <h1 className="text-lg font-bold text-slate-900">{tender.title}</h1>
                <p className="font-mono text-[11px] text-slate-400">
                  Source ID: {tender.source_tender_id} · Department: {tender.buyer_name || 'Not Recorded'}
                </p>
              </div>

              <div className="text-left lg:text-right shrink-0 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Estimated Tender Value (Notice Estimate)
                </div>
                <div className="text-xl font-bold font-mono text-slate-900">
                  {formatInrLakh(tender.estimated_value, 2)}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {formatInrCrore(tender.estimated_value, 3)} · Not a disbursement/payment
                </div>
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Procuring Department</span>
                <Link
                  href={`/entities/vendors?tab=departments&search=${encodeURIComponent(tender.buyer_name || '')}`}
                  className="mt-1 block font-semibold text-[#0F3264] hover:underline truncate"
                >
                  {tender.buyer_name || 'Not Recorded'}
                </Link>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Category &amp; Method</span>
                <div className="mt-1 font-semibold text-slate-900">
                  {tender.category || 'Unclassified'} ({tender.procurement_method || 'Unknown'})
                </div>
                <div className="text-[11px] text-slate-500">Contract Type: {tender.contract_type || 'Not Recorded'}</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Notice Dates</span>
                <div className="mt-1 font-semibold text-slate-900">
                  Published: {tender.date_published ? tender.date_published.substring(0, 10) : 'Not Recorded'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Bid Opening: {tender.bid_opening_date ? tender.bid_opening_date.substring(0, 10) : 'Not Recorded'}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Participation &amp; Peer Rank</span>
                <div className="mt-1 font-semibold text-slate-900">
                  Bidders: {tender.number_of_tenderers !== null && tender.number_of_tenderers !== undefined ? tender.number_of_tenderers : 'Not Recorded'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Peer Percentile: {tender.peer_percentile !== null && tender.peer_percentile !== undefined ? `${tender.peer_percentile}th` : 'Not Available'}
                </div>
              </div>
            </div>

            {/* Recommended Actions & Plain-Language Summary */}
            <div className="rounded border border-[#D3E2F4] bg-[#EDF4FC] p-3.5 text-xs space-y-1.5">
              <div className="font-bold text-[#0B2D5C]">Plain-Language Assessment &amp; Recommended Audit Actions</div>
              <p className="text-slate-800">
                {tender.score?.audit_explanation ||
                  'Risk score summarizes statistical deviations across competition, submission timelines, value distribution, and splitting indicators.'}
              </p>
              <p className="text-slate-700">
                <strong>Recommended Action:</strong>{' '}
                {(tender.risk_checks ?? []).some((c) => c.status === 'Flagged')
                  ? `Verify primary tender file for flagged checks (${(tender.risk_checks ?? [])
                      .filter((c) => c.status === 'Flagged')
                      .map((c) => c.name)
                      .join(', ')}), corroborate bidder roster and invoice vouchers, and record an auditor disposition below.`
                  : 'No major statistical flags triggered. Spot-check supporting tender documents if selected for routine sampling.'}
              </p>
            </div>
          </section>

          {/* Component Score Breakdown & Rule Indicators */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Hybrid Score Breakdown</h2>
              <p className="text-[11px] text-slate-500">
                Weighted composite: Isolation Forest ML (35%) + Competition (25%) + Timing (20%) + Forensic/Benford (20%).
              </p>
              <div className="space-y-2.5 pt-1">
                {[
                  { label: 'ML Anomaly (Isolation Forest)', val: (tender.score as any)?.score_ml_component },
                  { label: 'Competition Rules', val: (tender.score as any)?.score_competition_component },
                  { label: 'Timing & Process Rules', val: (tender.score as any)?.score_timing_component },
                  { label: 'Forensic (Benford & Splitting)', val: (tender.score as any)?.score_forensic_component },
                ].map((c) => {
                  const pct = c.val !== null && c.val !== undefined ? Math.min(100, Math.max(0, Number(c.val))) : null;
                  return (
                    <div key={c.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">{c.label}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {pct !== null ? `${pct.toFixed(1)}/100` : 'Not Available'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded bg-slate-100 overflow-hidden">
                        <div className="h-full bg-[#0F3264]" style={{ width: `${pct ?? 0}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">Triggered Rule Indicators</div>
                <div className="flex flex-wrap gap-1.5">
                  {parseRedFlags(tender.red_flags).length === 0 ? (
                    <span className="text-xs text-slate-500">No rule flags triggered.</span>
                  ) : (
                    parseRedFlags(tender.red_flags).map((f) => (
                      <span key={f} className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                        {f}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* SHAP Feature Attribution Chart */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#E67E22]" />
                  SHAP Feature Attributions
                </h2>
                <span className="font-mono text-[10px] text-slate-500">TreeExplainer</span>
              </div>
              {!tender.drivers || tender.drivers.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No SHAP feature drivers stored for this tender.</p>
              ) : (
                <div className="space-y-3">
                  {tender.drivers.map((d, idx) => {
                    const increases = d.direction?.toLowerCase().includes('increase');
                    const maxMag = Math.max(0.01, ...tender.drivers!.map((x) => x.magnitude || 0));
                    const barPct = Math.min(100, Math.round(((d.magnitude || 0) / maxMag) * 100));
                    return (
                      <div key={d.driver_id || d.feature || idx} className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900">
                            #{d.rank} {d.feature_name || d.display_name || d.feature}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              increases ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {increases ? 'Increases Risk' : 'Reduces Risk'} (|{d.magnitude.toFixed(4)}|)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded bg-white border border-slate-200 overflow-hidden">
                          <div className={`h-full ${increases ? 'bg-[#E67E22]' : 'bg-emerald-600'}`} style={{ width: `${barPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 8 Statutory & Forensic Risk Checks */}
          <section className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Eight-Point Procurement Risk Checks</h2>
                <p className="text-[11px] text-slate-500">
                  Evaluated from verified database records; missing fields report Insufficient Data rather than fabricating values.
                </p>
              </div>
              <Link
                href={`/evidence/documents?tender_id=${tender.tender_id}`}
                className="text-xs font-semibold text-[#0F3264] hover:underline flex items-center gap-1"
              >
                <FileCheck2 className="h-3.5 w-3.5" /> Verify Invoice in Document Analysis
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left gov-table">
                <thead>
                  <tr>
                    <th>Risk Check</th>
                    <th>Status</th>
                    <th>Metric</th>
                    <th>Evidence / Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(tender.risk_checks ?? []).map((chk) => (
                    <tr key={chk.key}>
                      <td className="font-semibold text-slate-900 whitespace-nowrap">{chk.name}</td>
                      <td className="whitespace-nowrap">
                        <CheckStatusBadge status={chk.status} />
                      </td>
                      <td className="font-mono text-[11px] text-slate-600 whitespace-nowrap">{chk.metric || '—'}</td>
                      <td className="text-slate-700">{chk.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Auditor Feedback & Investigation Case Status */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form onSubmit={handleSubmitFeedback} className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Auditor Disposition &amp; Feedback</h2>
              <p className="text-[11px] text-slate-500">
                Appends an immutable disposition to <code className="font-mono">auditor_labels</code> for supervised retraining.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['Confirmed Issue', 'False Positive', 'Needs Info'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDisposition(opt)}
                    className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                      disposition === opt
                        ? 'border-[#0F3264] bg-[#0F3264] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Primary verification reason (required)..."
                className="field"
              />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional auditor observations (optional)..."
                className="field"
              />
              <div className="flex items-center justify-between gap-2">
                {feedbackMsg ? (
                  <span className={`text-xs font-medium ${feedbackMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                    {feedbackMsg.text}
                  </span>
                ) : (
                  <span />
                )}
                <button type="submit" disabled={feedbackBusy} className="btn btn-primary">
                  {feedbackBusy ? 'Saving...' : 'Submit Disposition'}
                </button>
              </div>
            </form>

            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Investigation Case Status</h2>
              {tender.active_case_id ? (
                <div className="space-y-3">
                  <div className="rounded border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    Active Investigation Case: <strong className="font-mono">{tender.active_case_id.slice(0, 8).toUpperCase()}</strong>
                  </div>
                  <Link href={`/reports/case-reports?case_id=${tender.active_case_id}`} className="btn btn-primary w-full">
                    <Briefcase className="h-3.5 w-3.5" />
                    Open Case in Audit Reports
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    No investigation case has been opened for this tender yet. Create a formal case to record evidence, remarks, and export an Audit Report.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenCase}
                    disabled={createCase.isPending}
                    className="btn btn-primary w-full"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    {createCase.isPending ? 'Opening Case...' : 'Open Investigation Case'}
                  </button>
                  {caseMsg && <p className="text-xs text-slate-700">{caseMsg}</p>}
                </div>
              )}

              {/* Items & Milestones quick counts */}
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                <div>Line Items Recorded: <strong className="text-slate-900">{tender.items?.length ?? 0}</strong></div>
                <div>Milestones Recorded: <strong className="text-slate-900">{tender.milestones?.length ?? 0}</strong></div>
              </div>
            </div>
          </section>

          {/* Collapsed Technical Details (Scope, Line Items, Milestones) */}
          <details className="rounded-lg border border-slate-200 bg-white shadow-xs">
            <summary className="cursor-pointer px-5 py-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
              Technical Details: Tender Scope, Line Items ({tender.items?.length ?? 0}) &amp; Milestones ({tender.milestones?.length ?? 0})
            </summary>
            <div className="border-t border-slate-200 p-5 space-y-4">
              {tender.description && (
                <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <strong className="block text-[10px] uppercase text-slate-500 mb-1">Notice Scope / Description</strong>
                  {tender.description}
                </div>
              )}
              <div className="text-[11px] font-mono text-slate-500">
                Model Version: {tender.score?.model_version || '1.0.0'} · Tender UUID: {tender.tender_id} · External Ref: {tender.external_reference || 'Not Recorded'}
              </div>
              {tender.items && tender.items.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Tender Line Items ({tender.items.length})
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded">
                    <table className="w-full text-left gov-table">
                      <thead>
                        <tr>
                          <th>Description</th>
                          <th>Classification</th>
                          <th className="text-right">Quantity</th>
                          <th className="text-right">Unit Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {tender.items.map((it) => (
                          <tr key={it.item_id}>
                            <td className="font-medium text-slate-900">{it.description || '—'}</td>
                            <td className="font-mono text-slate-500">{it.classification_code || '—'}</td>
                            <td className="text-right font-mono">{it.quantity !== null && it.quantity !== undefined ? it.quantity : '—'}</td>
                            <td className="text-right font-mono">
                              {it.unit_price !== null && it.unit_price !== undefined ? `₹${Number(it.unit_price).toLocaleString('en-IN')}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tender.milestones && tender.milestones.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Milestones ({tender.milestones.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {tender.milestones.map((m) => (
                      <div key={m.milestone_id} className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">{m.type || 'Milestone'}</span>
                          <span className="font-mono">{m.due_date ? m.due_date.substring(0, 10) : 'Date N/A'}</span>
                        </div>
                        <div className="font-semibold text-slate-900 mt-1">{m.title || '—'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
