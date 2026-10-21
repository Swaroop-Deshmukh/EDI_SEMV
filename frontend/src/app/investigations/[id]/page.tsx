'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ShieldAlert,
  ArrowLeft,
  Building2,
  Calendar,
  DollarSign,
  FileText,
  Clock,
  Layers,
  Share2,
  FileCheck,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Plus,
  ExternalLink,
  Briefcase,
  TrendingUp,
  Download,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Printer,
  ChevronRight,
  Activity,
} from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { useAuth } from '@/context/AuthContext';
import { useTender, useInvestigation } from '@/api/hooks';
import { RiskBadge } from '@/components/common/RiskBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EvidencePanel } from '@/components/common/EvidencePanel';
import { Timeline } from '@/components/common/Timeline';
import { NetworkGraph } from '@/components/common/NetworkGraph';
import { Modal } from '@/components/common/Modal';
import { exportCaseToPdf } from '@/utils/export';
import { mapInvestigationToCase } from '@/utils/adapters';
import { InvestigationCase, CaseStatus } from '@/types';

export default function InvestigationWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id as string);

  const { cases, getCaseById, createCase, updateCaseStatus, addNote, addEvidence, isLoading: isCasesLoading } = useCases();
  const { currentUser, activeRole } = useAuth();

  // Fetch live investigation dossier directly from API
  const { data: invData, isLoading: isInvLoading } = useInvestigation(id);
  const contextCase = getCaseById(id);
  const existingCase = invData ? mapInvestigationToCase(invData) : contextCase;
  const targetTenderId = existingCase?.primaryContractId || id;

  // Fetch live tender details (scores, SHAP drivers, line items)
  const { data: tender, isLoading: isTenderLoading } = useTender(targetTenderId);

  // Fallback case if no formal case initiated yet
  const activeCase: InvestigationCase = existingCase || {
    id: id,
    caseNumber: `DRAFT-${id.substring(0, 8).toUpperCase()}`,
    title: tender ? `Preliminary Inquiry: ${tender.title}` : `Inquiry for Notice ${id}`,
    primaryContractId: targetTenderId,
    primaryContractNumber: tender?.ocid || targetTenderId,
    buyerName: tender?.buyer_name || 'Procuring Authority',
    riskScore: Math.round(tender?.risk_score || 75),
    priority: tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH',
    status: 'NEW',
    assignedAuditorId: currentUser.id,
    assignedAuditorName: currentUser.name,
    assignedAuditorRole: currentUser.role,
    createdAt: new Date().toLocaleDateString('en-IN'),
    lastUpdatedAt: new Date().toLocaleDateString('en-IN'),
    summary: tender ? `Flagged by calibrated anomaly detection engine. Calibrated Risk Score: ${Math.round(tender.risk_score || 0)}/100.` : 'Preliminary inquiry dossier.',
    evidenceItems: [],
    notes: [],
    timeline: [
      {
        id: 'TL-INIT',
        timestamp: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        title: 'Dossier Workspace Opened',
        description: 'Auditor opened investigation workspace for preliminary forensic review.',
        actorName: currentUser.name,
        actorRole: currentUser.role,
        type: 'CREATION',
      },
    ],
    recommendedAction: 'Verify procedural submission windows, evaluate sole-bidder factors, and review milestone vouchers.',
  };

  const [activeTab, setActiveTab] = useState<'overview' | 'shap' | 'evidence' | 'timeline' | 'network'>('overview');
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false);
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceType, setEvidenceType] = useState('CONTRACT');
  const [escalateReason, setEscalateReason] = useState('');

  // Handlers for Persisted API Mutations
  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    setIsSubmitting(true);
    try {
      if (!existingCase) {
        // Create case first if it doesn't exist
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: `Inquiry into ${tender?.title || targetTenderId}`,
          priority: (tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH') as any,
          summary: activeCase.summary,
        });
        await addNote(created.id, noteText);
      } else {
        await addNote(existingCase.id, noteText);
      }
      setNoteText('');
      setIsNoteModalOpen(false);
    } catch (err) {
      console.error('Failed to attach note:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddEvidenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceTitle.trim()) return;

    setIsSubmitting(true);
    try {
      if (!existingCase) {
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: `Inquiry into ${tender?.title || targetTenderId}`,
          priority: (tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH') as any,
          summary: activeCase.summary,
        });
        await addEvidence(created.id, {
          title: evidenceTitle,
          type: evidenceType,
          summary: evidenceSummary || 'Attached by auditor during forensic inquiry.',
          referenceId: `REF-${Date.now()}`,
          isVerified: true,
        });
      } else {
        await addEvidence(existingCase.id, {
          title: evidenceTitle,
          type: evidenceType,
          summary: evidenceSummary || 'Attached by auditor during forensic inquiry.',
          referenceId: `REF-${Date.now()}`,
          isVerified: true,
        });
      }
      setEvidenceTitle('');
      setEvidenceSummary('');
      setIsEvidenceModalOpen(false);
    } catch (err) {
      console.error('Failed to attach evidence:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEscalateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      let caseId = existingCase?.id;
      if (!caseId) {
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: `Inquiry into ${tender?.title || targetTenderId}`,
          priority: 'CRITICAL',
          summary: activeCase.summary,
        });
        caseId = created.id;
      }
      await updateCaseStatus(caseId, 'ESCALATED', escalateReason || 'Case escalated to Senior Supervisory Auditor for formal review.');
      setIsEscalateModalOpen(false);
      setEscalateReason('');
    } catch (err) {
      console.error('Failed to escalate case:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportPdf = () => {
    exportCaseToPdf(activeCase);
  };

  if ((isInvLoading || isCasesLoading) && !existingCase && !tender) {
    return (
      <div className="p-16 flex flex-col items-center justify-center text-slate-500 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-slate-700" />
        <span className="text-xs font-semibold">Loading investigation dossier from live database...</span>
      </div>
    );
  }

  const riskLevel = (tender?.risk_band?.toUpperCase() || activeCase.priority || 'HIGH') as any;

  return (
    <div className="space-y-6">
      {/* Back link & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/investigations/cases"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Case Management</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsNoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
            <span>Add Note</span>
          </button>

          <button
            onClick={() => setIsEvidenceModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            <span>Attach Evidence</span>
          </button>

          <button
            onClick={() => setIsEscalateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors shadow-xs"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Escalate Dossier</span>
          </button>

          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Dossier (PDF)</span>
          </button>
        </div>
      </div>

      {/* Main Dossier Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-mono text-xs font-bold bg-slate-100 text-slate-800 px-2.5 py-0.5 rounded">
                {activeCase.caseNumber}
              </span>
              <RiskBadge score={activeCase.riskScore} level={riskLevel} />
              <StatusBadge status={activeCase.status} />
              <span className="text-2xs font-bold text-slate-500 uppercase tracking-wider">
                Priority: {activeCase.priority}
              </span>
            </div>
            <h1 className="text-lg font-bold text-slate-900">{activeCase.title}</h1>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Tender Notice OCID: {activeCase.primaryContractNumber} • Database Case UUID: {activeCase.id}
            </p>
          </div>

          <div className="text-left lg:text-right font-mono shrink-0">
            <div className="text-2xs text-slate-400 uppercase">Estimated Sanction Value</div>
            <div className="text-xl font-bold text-slate-900">
              ₹{(((tender?.estimated_value || 48500000)) / 100000).toFixed(2)} Lakhs
            </div>
            <div className="text-2xs text-slate-500 font-sans mt-0.5">
              Assigned: <strong>{activeCase.assignedAuditorName}</strong> ({activeCase.assignedAuditorRole})
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 space-x-6 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 transition-colors flex items-center gap-1.5 ${
              activeTab === 'overview'
                ? 'border-b-2 border-slate-900 text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Case Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('shap')}
            className={`pb-3 transition-colors flex items-center gap-1.5 ${
              activeTab === 'shap'
                ? 'border-b-2 border-slate-900 text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-purple-600" />
            <span>SHAP Driver Breakdown</span>
            {tender?.drivers && (
              <span className="bg-purple-100 text-purple-800 text-3xs px-1.5 py-0.2 rounded-full">
                {tender.drivers.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('evidence')}
            className={`pb-3 transition-colors flex items-center gap-1.5 ${
              activeTab === 'evidence'
                ? 'border-b-2 border-slate-900 text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Evidence Locker ({activeCase.evidenceItems.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('timeline')}
            className={`pb-3 transition-colors flex items-center gap-1.5 ${
              activeTab === 'timeline'
                ? 'border-b-2 border-slate-900 text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Chronological Audit Trail ({activeCase.timeline.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('network')}
            className={`pb-3 transition-colors flex items-center gap-1.5 ${
              activeTab === 'network'
                ? 'border-b-2 border-slate-900 text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Network Analysis</span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Procuring Entity</span>
                <span className="font-bold text-slate-900 text-sm block">
                  {tender?.buyer_name || activeCase.buyerName}
                </span>
                <span className="text-2xs text-slate-500">Authority ID: {tender?.buyer_id || 'N/A'}</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Procedural Method</span>
                <span className="font-bold text-slate-900 text-sm block">
                  {tender?.category || 'Works'} ({tender?.procurement_method || 'open'})
                </span>
                <span className="text-2xs text-slate-500">Participants: {tender?.number_of_tenderers ?? 1} bidder(s)</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Notice Submission Period</span>
                <span className="font-bold text-slate-900 text-sm block font-mono">
                  {tender?.duration_days || 14} Calendar Days
                </span>
                <span className="text-2xs text-slate-500">
                  Published: {tender?.date_published ? tender.date_published.substring(0, 10) : 'N/A'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Executive Case Summary & Observed Indicators
              </h3>
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-2">
                <p>{activeCase.summary}</p>
                {tender?.description && (
                  <p className="pt-2 border-t border-slate-200 text-2xs text-slate-500">
                    <strong>Notice Scope:</strong> {tender.description}
                  </p>
                )}
              </div>
            </div>

            {/* Auditor Notes Feed */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Case Notes & Audit Observations ({activeCase.notes.length})
                </h3>
                <button
                  onClick={() => setIsNoteModalOpen(true)}
                  className="text-xs font-semibold text-slate-900 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Observation
                </button>
              </div>

              {activeCase.notes.length === 0 ? (
                <div className="p-6 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                  No case notes recorded yet. Use the &ldquo;Add Note&rdquo; button to record forensic observations.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeCase.notes.map((n) => (
                    <div key={n.id} className="p-3.5 bg-white border border-slate-200 rounded-lg shadow-2xs space-y-1 text-xs">
                      <div className="flex items-center justify-between text-2xs text-slate-400">
                        <span className="font-semibold text-slate-700">{n.authorName} ({n.authorRole})</span>
                        <span className="font-mono">{n.timestamp}</span>
                      </div>
                      <p className="text-slate-800 leading-relaxed">{n.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SHAP Driver Waterfall / Horizontal Bar (Task 4) */}
        {activeTab === 'shap' && (
          <div className="space-y-6">
            <div className="p-4 bg-purple-50/60 rounded-lg border border-purple-200 flex items-start gap-3">
              <Activity className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
              <div className="text-xs">
                <h4 className="font-bold text-purple-950">SHAP (SHapley Additive exPlanations) Forensic Breakdown</h4>
                <p className="text-purple-800 mt-0.5 leading-relaxed">
                  Feature attributions derived from the Isolation Forest model explain why this notice was flagged. Positive values indicate features that pushed the score towards the high-risk band, while negative values indicate mitigating factors.
                </p>
              </div>
            </div>

            {isTenderLoading ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center">
                <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
                <span className="text-xs">Computing SHAP feature attributions...</span>
              </div>
            ) : !tender?.drivers || tender.drivers.length === 0 ? (
              <div className="p-12 text-center bg-slate-50 border border-slate-200 rounded-lg text-slate-500">
                <p className="text-xs font-semibold">No SHAP attribution drivers available for this record.</p>
                <p className="text-2xs text-slate-400 mt-1">This notice is within baseline distribution thresholds.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                  <span>Feature Attribution & Direction</span>
                  <div className="flex items-center gap-4 text-2xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-red-500" />
                      Elevates Risk (Positive SHAP)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-emerald-500" />
                      Reduces Risk (Negative SHAP)
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {tender.drivers.map((d) => {
                    const isIncrease = d.direction === 'increases_risk';
                    const pct = Math.min(100, Math.max(12, Math.round(d.magnitude * 100)));
                    return (
                      <div
                        key={d.feature_name}
                        className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-2 hover:border-slate-300 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-2xs text-slate-400 mr-2">Rank #{d.rank}</span>
                            <span className="text-sm font-bold text-slate-900">{d.display_name}</span>
                            <span className="text-2xs font-mono text-slate-400 ml-2">({d.feature_name})</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800">
                              SHAP: {d.shap_value.toFixed(4)}
                            </span>
                            <span
                              className={`text-2xs font-bold px-2 py-0.5 rounded ${
                                isIncrease
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {isIncrease ? 'Elevates Risk' : 'Reduces Risk'}
                            </span>
                          </div>
                        </div>

                        {/* Horizontal Bar Visualizer */}
                        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden p-0.5">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isIncrease
                                ? 'bg-gradient-to-r from-red-400 to-red-600'
                                : 'bg-gradient-to-r from-emerald-400 to-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex justify-between text-3xs text-slate-400 font-mono">
                          <span>Attribution Weight: {pct}%</span>
                          <span>Direction: {d.direction}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Evidence Locker Tab */}
        {activeTab === 'evidence' && (
          <EvidencePanel
            evidenceList={activeCase.evidenceItems}
            onAddEvidenceClick={() => setIsEvidenceModalOpen(true)}
          />
        )}

        {/* Timeline Tab */}
        {activeTab === 'timeline' && (
          <div className="p-2">
            <Timeline events={activeCase.timeline} />
          </div>
        )}

        {/* Network Analysis Tab (Task 2: Clear empty state) */}
        {activeTab === 'network' && (
          <NetworkGraph height={480} />
        )}
      </div>

      {/* Note Modal */}
      {isNoteModalOpen && (
        <Modal title="Add Forensic Case Note" isOpen={isNoteModalOpen} onClose={() => setIsNoteModalOpen(false)}>
          <form onSubmit={handleAddNoteSubmit} className="space-y-4">
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Auditor Note Content
              </label>
              <textarea
                required
                rows={4}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Record procedural observations, contact with procuring officer, or voucher review details..."
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsNoteModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !noteText.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded disabled:opacity-50"
              >
                {isSubmitting ? 'Saving Note...' : 'Commit Note'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Evidence Modal */}
      {isEvidenceModalOpen && (
        <Modal title="Attach Evidence Record" isOpen={isEvidenceModalOpen} onClose={() => setIsEvidenceModalOpen(false)}>
          <form onSubmit={handleAddEvidenceSubmit} className="space-y-3">
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Evidence Title
              </label>
              <input
                type="text"
                required
                value={evidenceTitle}
                onChange={(e) => setEvidenceTitle(e.target.value)}
                placeholder="e.g. Technical Bid Minutes - Oct 2026"
                className="w-full p-2 text-xs border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Evidence Category
              </label>
              <select
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                className="w-full p-2 text-xs border border-slate-300 rounded text-slate-900 bg-white"
              >
                <option value="CONTRACT">Contract Document</option>
                <option value="INVOICE">Invoice / Voucher OCR</option>
                <option value="ML_ANALYSIS">ML / SHAP Analysis Record</option>
                <option value="AUDITOR_NOTE">Signed Memo / Inspection Note</option>
              </select>
            </div>
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Description / Chain of Custody Note
              </label>
              <textarea
                rows={3}
                value={evidenceSummary}
                onChange={(e) => setEvidenceSummary(e.target.value)}
                placeholder="Preserved for verification by vigilance cell..."
                className="w-full p-2 text-xs border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsEvidenceModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !evidenceTitle.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded disabled:opacity-50"
              >
                {isSubmitting ? 'Recording...' : 'Attach Evidence'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Escalate Modal */}
      {isEscalateModalOpen && (
        <Modal title="Escalate Investigation to Supervisory Cell" isOpen={isEscalateModalOpen} onClose={() => setIsEscalateModalOpen(false)}>
          <form onSubmit={handleEscalateSubmit} className="space-y-4">
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 leading-relaxed">
              <strong>Escalation Notice:</strong> Transitioning this case to &ldquo;Escalated&rdquo; flags the dossier for senior vigilance review and writes an immutable audit record to PostgreSQL.
            </div>
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Reason for Escalation
              </label>
              <textarea
                required
                rows={3}
                value={escalateReason}
                onChange={(e) => setEscalateReason(e.target.value)}
                placeholder="Identify key statutory breaches, compressed submission windows, or non-competitive sole bidder concerns..."
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsEscalateModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !escalateReason.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded disabled:opacity-50"
              >
                {isSubmitting ? 'Escalating...' : 'Confirm Escalation'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
