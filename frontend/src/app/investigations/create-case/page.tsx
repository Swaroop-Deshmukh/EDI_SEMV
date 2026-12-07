'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, PlusCircle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { useTender, useTenders } from '@/api/hooks';

function CreateCaseForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tenderIdParam = searchParams.get('tender_id') || '';

  const { createCase } = useCases();

  // If a tenderId was passed in query, load its details
  const { data: tenderDetail } = useTender(tenderIdParam);
  // Also load a list of top elevated risk notices for the dropdown
  const { data: highRiskTendersData } = useTenders({ risk_band: 'High', page_size: 10 });

  const [selectedTenderId, setSelectedTenderId] = useState(tenderIdParam);
  const [caseTitle, setCaseTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [priority, setPriority] = useState<'Urgent' | 'High' | 'Medium' | 'Low'>('High');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Prefill the form once per source tender. Adjusting state during render (instead of in an
  // effect) is React's pattern for resetting state when an input changes.
  const firstHighRisk = highRiskTendersData?.items?.[0];
  const prefillSource = tenderDetail
    ? `detail:${tenderDetail.tender_id}`
    : tenderIdParam
      ? `param:${tenderIdParam}`
      : firstHighRisk
        ? `top:${firstHighRisk.tender_id}`
        : null;
  const [appliedPrefill, setAppliedPrefill] = useState<string | null>(null);
  if (prefillSource && prefillSource !== appliedPrefill && !(prefillSource.startsWith('top:') && appliedPrefill)) {
    setAppliedPrefill(prefillSource);
    if (tenderDetail) {
      setSelectedTenderId(tenderDetail.tender_id);
      setCaseTitle(`Inquiry into Notice: ${tenderDetail.title.substring(0, 60)}`);
      setSummary(
        `Formal inquiry initiated based on elevated calibrated risk score (${Math.round(
          tenderDetail.risk_score || 0
        )}/100) and procedural timing flags.`
      );
      setPriority(tenderDetail.risk_band === 'Critical' ? 'Urgent' : tenderDetail.risk_band === 'High' ? 'High' : 'Medium');
    } else if (tenderIdParam) {
      setSelectedTenderId(tenderIdParam);
      setCaseTitle(`Inquiry regarding Tender Notice ${tenderIdParam}`);
      setSummary('Formal investigation opened based on detected procurement anomalies.');
    } else if (firstHighRisk) {
      setSelectedTenderId(firstHighRisk.tender_id);
      setCaseTitle(`Inquiry into Notice: ${firstHighRisk.title.substring(0, 60)}`);
      setSummary(`Formal inquiry opened for notice ${firstHighRisk.ocid} based on elevated risk indicators.`);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenderId) return;

    setIsSubmitting(true);
    try {
      const created = await createCase({
        primaryContractId: selectedTenderId,
        primaryContractNumber: tenderDetail?.ocid || selectedTenderId,
        title: caseTitle || `Investigation on Tender ${selectedTenderId}`,
        priority: priority as any,
        buyerName: tenderDetail?.buyer_name || 'Procuring Authority',
        riskScore: Math.round(tenderDetail?.risk_score || 75),
        summary,
        recommendedAction: 'Verify physical milestone deliverables and audit procedural timelines.',
      });

      router.push(`/investigations/${created.id}`);
    } catch (err) {
      console.error('Failed to create investigation case:', err);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/investigations/cases"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Active Cases</span>
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              CASE DOSSIER INITIATION
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Initiate Formal Investigation Case</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Creates a trackable audit case file committed to PostgreSQL, assigns evidence permissions, and begins immutable audit logging.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Select Target Tender Notice
            </label>
            <div className="space-y-1.5">
              <input
                type="text"
                required
                value={selectedTenderId}
                onChange={(e) => setSelectedTenderId(e.target.value)}
                placeholder="Enter Tender UUID or OCID..."
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md font-mono text-slate-900 focus:ring-2 focus:ring-slate-900"
              />
              {highRiskTendersData?.items && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-3xs text-slate-400 self-center">Quick Select Elevated Risk:</span>
                  {highRiskTendersData.items.slice(0, 3).map((item) => (
                    <button
                      key={item.tender_id}
                      type="button"
                      onClick={() => {
                        setSelectedTenderId(item.tender_id);
                        setCaseTitle(`Inquiry into Notice: ${item.title.substring(0, 50)}`);
                        setSummary(`Formal inquiry opened for notice ${item.ocid}.`);
                      }}
                      className="text-3xs font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded"
                    >
                      {item.ocid.substring(0, 16)}...
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Investigation Title
            </label>
            <input
              type="text"
              required
              value={caseTitle}
              onChange={(e) => setCaseTitle(e.target.value)}
              placeholder="e.g. Inquiry into Single-Bidder Road Construction Notice"
              className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Initial Priority Level
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 bg-white focus:ring-2 focus:ring-slate-900"
            >
              <option value="Urgent">Urgent Priority (Immediate Escalation)</option>
              <option value="High">High Priority (Urgent Review)</option>
              <option value="Medium">Medium Priority (Standard Triage)</option>
              <option value="Low">Low Priority (Baseline Surveillance)</option>
            </select>
          </div>

          <div>
            <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              Preliminary Audit Findings & Justification
            </label>
            <textarea
              required
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Document observed anomalies, compressed submission windows, or forensic score drivers..."
              className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900 leading-relaxed"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-2xs text-slate-400">
              Action will be immutably recorded in the database audit log.
            </span>

            <button
              type="submit"
              disabled={isSubmitting || !selectedTenderId.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting to Database...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  <span>Create & Open Dossier</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CreateCasePage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-slate-500 flex flex-col items-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
          <span className="text-xs">Loading case dossier form...</span>
        </div>
      }
    >
      <CreateCaseForm />
    </Suspense>
  );
}
