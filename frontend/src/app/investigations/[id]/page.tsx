'use client';

import React, { useState, useEffect } from 'react';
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
  Check,
  HelpCircle,
  UserCheck,
  History,
} from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { useAuth } from '@/context/AuthContext';
import { useTender, useInvestigation } from '@/api/hooks';
import { apiClient } from '@/api/client';
import { RiskBadge } from '@/components/common/RiskBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EvidencePanel } from '@/components/common/EvidencePanel';
import { Timeline } from '@/components/common/Timeline';
import { Modal } from '@/components/common/Modal';
import { exportCaseToPdf } from '@/utils/export';
import { mapInvestigationToCase, parseRedFlags } from '@/utils/adapters';
import { InvestigationCase, CaseStatus } from '@/types';

type StepperStatus = 'Open' | 'Under Review' | 'Escalated' | 'Closed';

/** Reference for newly attached evidence; module-level because it is not render-pure. */
function makeEvidenceRef(): string {
  return `REF-${Date.now()}`;
}

export default function InvestigationWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id as string);

  const { cases, getCaseById, createCase, updateCaseStatus, addNote, addEvidence, isLoading: isCasesLoading } = useCases();
  const { currentUser, activeRole } = useAuth();

  // Fetch live investigation dossier directly from API
  const { data: invData, isLoading: isInvLoading, refetch: refetchInv } = useInvestigation(id);
  const contextCase = getCaseById(id);
  const existingCase = invData ? mapInvestigationToCase(invData) : contextCase;
  const targetTenderId = existingCase?.primaryContractId || id;

  // Fetch live tender details (scores, SHAP drivers, line items)
  const { data: tender, isLoading: isTenderLoading } = useTender(targetTenderId);

  // Fallback case if no formal case initiated yet (starts as Open)
  const activeCase: InvestigationCase = existingCase || {
    id: id,
    caseNumber: `CASE-${id.substring(0, 8).toUpperCase()}`,
    title: tender?.title ? `Inquiry: ${tender.title}` : `Inquiry for Notice ${id}`,
    primaryContractId: targetTenderId,
    primaryContractNumber: tender?.ocid || targetTenderId,
    buyerName: tender?.buyer_name || 'Procuring Authority',
    riskScore: Math.round(tender?.risk_score || 75),
    priority: tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH',
    status: 'Open',
    assignedAuditorId: currentUser.id,
    assignedAuditorName: currentUser.name,
    assignedAuditorRole: currentUser.role,
    createdAt: new Date().toLocaleDateString('en-IN'),
    lastUpdatedAt: new Date().toLocaleDateString('en-IN'),
    summary: tender
      ? `Flagged by calibrated anomaly detection engine. Calibrated Risk Score: ${Math.round(tender.risk_score || 0)}/100.`
      : 'Preliminary inquiry dossier.',
    evidenceItems: [],
    notes: [],
    timeline: [
      {
        id: 'TL-INIT',
        timestamp: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        title: 'Case Dossier Opened',
        description: 'Auditor opened formal inquiry workspace for procedural and financial verification.',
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
  const [isTransitionModalOpen, setIsTransitionModalOpen] = useState(false);
  const [isDispositionModalOpen, setIsDispositionModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Transition Stepper state
  const [targetStep, setTargetStep] = useState<StepperStatus>('Under Review');
  const [transitionReason, setTransitionReason] = useState('');
  const [secondReviewer, setSecondReviewer] = useState('Senior Supervisory Auditor (Guwahati Vigilance Cell)');

  // Disposition state
  const [dispositionChoice, setDispositionChoice] = useState<'Confirmed Issue' | 'False Positive' | 'Needs Info'>('Confirmed Issue');
  const [dispositionReason, setDispositionReason] = useState('');
  const [dispositionNotes, setDispositionNotes] = useState('');
  const [recordedDisposition, setRecordedDisposition] = useState<{
    disposition: string;
    reason: string;
    who: string;
    timestamp: string;
  } | null>(null);

  // Audit trail confirmation banner
  const [auditConfirmation, setAuditConfirmation] = useState<{
    action: string;
    timestamp: string;
    link: string;
  } | null>(null);

  // Form Inputs
  const [noteText, setNoteText] = useState('');
  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceType, setEvidenceType] = useState('CONTRACT');

  // Fetch existing labels on load
  useEffect(() => {
    if (targetTenderId) {
      apiClient.getLabels({ tender_id: targetTenderId }).then((res) => {
        if (res?.items && res.items.length > 0) {
          const latest = res.items[0];
          setRecordedDisposition({
            disposition: latest.disposition,
            reason: latest.reason,
            who: latest.who || latest.user_email || 'Auditor',
            timestamp: new Date(latest.created_at || latest.when).toLocaleDateString('en-IN'),
          });
        }
      }).catch(() => {});
    }
  }, [targetTenderId]);

  // Map active status to standard stepper steps
  const getNormalizedStatus = (s: string): StepperStatus => {
    const upper = (s || '').toUpperCase();
    if (upper === 'UNDER_REVIEW' || upper === 'UNDER REVIEW') return 'Under Review';
    if (upper === 'ESCALATED') return 'Escalated';
    if (upper === 'CLOSED' || upper === 'RESOLVED') return 'Closed';
    return 'Open';
  };

  const currentStep = getNormalizedStatus(activeCase.status);
  const steps: StepperStatus[] = ['Open', 'Under Review', 'Escalated', 'Closed'];

  const triggerAuditConfirmation = (action: string) => {
    setAuditConfirmation({
      action,
      timestamp: new Date().toLocaleTimeString('en-IN'),
      link: '/security/audit-log',
    });
  };

  // Status Stepper Transition Handler
  const handleTransitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionReason.trim()) return;

    setIsSubmitting(true);
    try {
      let caseId = existingCase?.id;
      if (!caseId) {
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: tender?.title ? `Inquiry: ${tender.title}` : `Inquiry for Notice ${targetTenderId}`,
          priority: (tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH') as any,
          summary: activeCase.summary,
        });
        caseId = created.id;
      }

      const noteContent = targetStep === 'Escalated'
        ? `Status transitioned to ${targetStep}. Reason: ${transitionReason}. Assigned Second Reviewer: ${secondReviewer}.`
        : `Status transitioned to ${targetStep}. Reason: ${transitionReason}.`;

      await updateCaseStatus(caseId, targetStep as any, noteContent);
      triggerAuditConfirmation(`CASE_STATUS_TRANSITION [${currentStep} -> ${targetStep}]`);
      setIsTransitionModalOpen(false);
      setTransitionReason('');
      refetchInv();
    } catch (err) {
      console.error('Failed to transition case status:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Disposition Recording Handler
  const handleDispositionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispositionReason.trim() || dispositionReason.trim().length < 5) return;

    setIsSubmitting(true);
    try {
      await apiClient.recordDisposition({
        tender_id: targetTenderId,
        disposition: dispositionChoice,
        reason: dispositionReason.trim(),
        notes: dispositionNotes.trim() || undefined,
      });

      setRecordedDisposition({
        disposition: dispositionChoice,
        reason: dispositionReason.trim(),
        who: currentUser.name,
        timestamp: new Date().toLocaleDateString('en-IN'),
      });

      triggerAuditConfirmation(`AUDITOR_DISPOSITION_RECORDED [${dispositionChoice}]`);
      setIsDispositionModalOpen(false);
      setDispositionReason('');
      setDispositionNotes('');
    } catch (err) {
      console.error('Failed to record disposition:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add Note Handler
  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    setIsSubmitting(true);
    try {
      let caseId = existingCase?.id;
      if (!caseId) {
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: tender?.title ? `Inquiry: ${tender.title}` : `Inquiry for Notice ${targetTenderId}`,
          priority: (tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH') as any,
          summary: activeCase.summary,
        });
        caseId = created.id;
      }
      await addNote(caseId, noteText);
      triggerAuditConfirmation('AUDIT_NOTE_ATTACHED');
      setNoteText('');
      setIsNoteModalOpen(false);
      refetchInv();
    } catch (err) {
      console.error('Failed to attach note:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Attach Evidence Handler
  const handleAddEvidenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceTitle.trim()) return;

    setIsSubmitting(true);
    try {
      let caseId = existingCase?.id;
      if (!caseId) {
        const created = await createCase({
          primaryContractId: targetTenderId,
          primaryContractNumber: tender?.ocid || targetTenderId,
          title: tender?.title ? `Inquiry: ${tender.title}` : `Inquiry for Notice ${targetTenderId}`,
          priority: (tender?.risk_band === 'Critical' ? 'CRITICAL' : 'HIGH') as any,
          summary: activeCase.summary,
        });
        caseId = created.id;
      }
      await addEvidence(caseId, {
        title: evidenceTitle,
        type: evidenceType,
        summary: evidenceSummary || 'Attached by auditor during forensic inquiry.',
        referenceId: makeEvidenceRef(),
        isVerified: true,
      });
      triggerAuditConfirmation('EVIDENCE_CHAIN_RECORDED');
      setEvidenceTitle('');
      setEvidenceSummary('');
      setIsEvidenceModalOpen(false);
      refetchInv();
    } catch (err) {
      console.error('Failed to attach evidence:', err);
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

  const riskLevel = (tender?.risk_band?.toUpperCase() || 'HIGH') as any;

  // Unified timeline merging system events + auditor actions
  const mergedTimeline = [
    {
      id: 'TL-SYS-01',
      timestamp: tender?.date_published ? new Date(tender.date_published).toLocaleDateString('en-IN') : '2026-01-01',
      title: 'Tender Notice Published to Public Portal',
      description: `Notice published by ${tender?.buyer_name || 'Procuring Authority'} with estimated sanction value ₹${(((tender?.estimated_value || 0)) / 100000).toFixed(2)} Lakhs.`,
      actorName: 'Procurement Portal Daemon',
      actorRole: 'System Ingestion',
      type: 'CREATION' as const,
    },
    {
      id: 'TL-SYS-02',
      timestamp: tender?.date_published ? new Date(tender.date_published).toLocaleDateString('en-IN') : '2026-01-02',
      title: `Calibrated Risk Engine Evaluated Score: ${Math.round(tender?.risk_score || 0)}/100`,
      description: `Flags generated: ${
        parseRedFlags(tender?.red_flags).join('; ') || 'none'
      }. Isolation Forest & timing heuristics executed.`,
      actorName: 'AI Risk Engine v1.0',
      actorRole: 'Automated Scoring',
      type: 'REVIEW' as const,
    },
    ...activeCase.timeline,
  ];

  return (
    <div className="space-y-6">
      {/* Audit Confirmation Toast Banner */}
      {auditConfirmation && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-xs text-emerald-900 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Action recorded in tamper-evident audit log:</strong>{' '}
              <span className="font-mono text-2xs bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200">
                {auditConfirmation.action}
              </span>{' '}
              at {auditConfirmation.timestamp}
            </span>
          </div>

          <Link
            href={auditConfirmation.link}
            className="text-2xs font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 shrink-0"
          >
            <span>View Audit Log</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* Top Header & Navigation Actions */}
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
            <span>Add Observation</span>
          </button>

          <button
            onClick={() => setIsEvidenceModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            <span>Attach Evidence</span>
          </button>

          <button
            onClick={() => {
              setTargetStep(currentStep === 'Open' ? 'Under Review' : currentStep === 'Under Review' ? 'Escalated' : 'Closed');
              setIsTransitionModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors shadow-2xs"
          >
            <Activity className="w-3.5 h-3.5 text-slate-700" />
            <span>Advance Status</span>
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

      {/* Status Stepper Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-2xs font-bold uppercase tracking-wider text-slate-500 font-mono">
            INVESTIGATION WORKFLOW STEPPER &bull; FORMAL LIFECYCLE
          </h3>
          <span className="text-2xs text-slate-400 font-mono">
            Mandatory reasoning required on all stage transitions
          </span>
        </div>

        {/* 4-Step Stepper Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
          {steps.map((st, idx) => {
            const stepIndex = steps.indexOf(currentStep);
            const isCompleted = idx < stepIndex;
            const isCurrent = idx === stepIndex;

            return (
              <button
                key={st}
                onClick={() => {
                  setTargetStep(st);
                  setIsTransitionModalOpen(true);
                }}
                className={`p-3 rounded-lg border text-left transition-all relative ${
                  isCurrent
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : isCompleted
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950 hover:border-emerald-400'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-2xs mb-1">
                  <span className="font-mono font-bold">STAGE 0{idx + 1}</span>
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : isCurrent ? (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <div className="text-xs font-bold">{st}</div>
                <div className={`text-3xs mt-0.5 ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                  {idx === 0 && 'Initial triage & scope'}
                  {idx === 1 && 'Auditor analysis in progress'}
                  {idx === 2 && 'Supervisory cell review'}
                  {idx === 3 && 'Formal disposition closed'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Dossier Banner (Uses Real Tender Title) */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-mono text-xs font-bold bg-slate-100 text-slate-800 px-2.5 py-0.5 rounded">
                {activeCase.caseNumber}
              </span>
              <span data-testid="case-risk-badge">
                <RiskBadge score={Math.round(tender?.risk_score || activeCase.riskScore)} level={riskLevel} />
              </span>
              <StatusBadge status={activeCase.status} />
              <span className="text-2xs font-bold text-slate-500 uppercase tracking-wider">
                Priority: {activeCase.priority}
              </span>
            </div>
            {/* Real Tender Title */}
            <h1 className="text-lg font-bold text-slate-900">{tender?.title || activeCase.title}</h1>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Tender Notice OCID: {tender?.ocid || activeCase.primaryContractNumber} &bull; Case UUID: {activeCase.id}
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

        {/* DECIDE PHASE: Auditor Disposition & Feedback Loop Section */}
        <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-slate-700" />
                <span>DECIDE &bull; Auditor Disposition Assessment</span>
              </h3>
              <p className="text-2xs text-slate-500">
                Record official auditor disposition to train and calibrate downstream machine learning feedback loops.
              </p>
            </div>

            {recordedDisposition && (
              <span className="text-2xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                Logged: {recordedDisposition.disposition}
              </span>
            )}
          </div>

          {recordedDisposition ? (
            <div className="p-3 bg-white rounded border border-slate-200 space-y-1 text-xs">
              <div className="flex items-center justify-between text-2xs text-slate-400">
                <span>Disposition Recorded by: <strong>{recordedDisposition.who}</strong></span>
                <span className="font-mono">{recordedDisposition.timestamp}</span>
              </div>
              <p className="text-slate-800">
                <strong>Auditor Rationale:</strong> {recordedDisposition.reason}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                onClick={() => {
                  setDispositionChoice('Confirmed Issue');
                  setIsDispositionModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 transition-colors shadow-2xs"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Confirmed Issue</span>
              </button>

              <button
                onClick={() => {
                  setDispositionChoice('False Positive');
                  setIsDispositionModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors shadow-2xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>False Positive</span>
              </button>

              <button
                onClick={() => {
                  setDispositionChoice('Needs Info');
                  setIsDispositionModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors shadow-2xs"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                <span>Needs Info</span>
              </button>
            </div>
          )}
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
            <span>Unified Audit Trail ({mergedTimeline.length})</span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Procuring Entity</span>
                <Link
                  href={`/entities/buyers?search=${encodeURIComponent(tender?.buyer_name || activeCase.buyerName || '')}`}
                  className="font-bold text-blue-700 hover:underline text-sm block truncate"
                >
                  {tender?.buyer_name || activeCase.buyerName} &rarr;
                </Link>
                <span className="text-2xs text-slate-500">Authority ID: {tender?.buyer_id || 'N/A'}</span>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Procedural Method</span>
                <span className="font-bold text-slate-900 text-sm block">
                  {tender?.category || 'Works'} ({tender?.procurement_method || 'open'})
                </span>
                <span className="text-2xs text-slate-500">Participants: {tender?.number_of_tenderers ?? 1} participant(s)</span>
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
                Executive Case Summary &amp; Observed Indicators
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
                  Case Notes &amp; Audit Observations ({activeCase.notes.length})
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
                  No case notes recorded yet. Use the &ldquo;Add Observation&rdquo; button to record forensic observations.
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

        {/* SHAP Driver Waterfall */}
        {activeTab === 'shap' && (
          <div className="space-y-6">
            <div className="p-4 bg-purple-50/60 rounded-lg border border-purple-200 flex items-start gap-3">
              <Activity className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
              <div className="text-xs">
                <h4 className="font-bold text-purple-950">SHAP (SHapley Additive exPlanations) Forensic Breakdown</h4>
                <p className="text-purple-800 mt-0.5 leading-relaxed">
                  Feature attribution drivers quantify each procedural, timing, and financial metric&apos;s marginal contribution to this notice&apos;s calibrated risk score.
                </p>
              </div>
            </div>

            {(!tender?.drivers || tender.drivers.length === 0) ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No feature attribution drivers recorded for this notice.
              </div>
            ) : (
              <div className="space-y-3">
                {tender.drivers.map((d) => {
                  const isIncrease = d.direction === 'increases_risk';
                  const pct = Math.min(100, Math.max(10, Math.round(d.magnitude * 100)));

                  return (
                    <div
                      key={d.feature_name}
                      className="p-4 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-2xs text-slate-400 mr-2">Rank #{d.rank}</span>
                          <span className="text-sm font-bold text-slate-900">{d.display_name}</span>
                          <span className="text-2xs font-mono text-slate-400 ml-2">({d.feature_name})</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-800">
                            SHAP: {(d.shap_value ?? 0).toFixed(4)}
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

                      <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isIncrease ? 'bg-red-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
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

        {/* Unified Chronological Audit Trail */}
        {activeTab === 'timeline' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <History className="w-4 h-4 text-slate-700" />
                <span>Unified Audit Trail (System Ingestion &amp; Auditor Actions)</span>
              </h3>
              <span className="text-2xs text-slate-400">Append-Only Immutability</span>
            </div>
            <Timeline events={mergedTimeline} />
          </div>
        )}
      </div>

      {/* Note Modal */}
      {isNoteModalOpen && (
        <Modal title="Add Forensic Case Note" isOpen={isNoteModalOpen} onClose={() => setIsNoteModalOpen(false)}>
          <form onSubmit={handleAddNoteSubmit} className="space-y-4">
            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Auditor Observation Note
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

      {/* Stepper Status Transition Modal (Mandatory Reason + Second Reviewer for Escalation) */}
      {isTransitionModalOpen && (
        <Modal
          title={`Transition Case Status to "${targetStep}"`}
          isOpen={isTransitionModalOpen}
          onClose={() => setIsTransitionModalOpen(false)}
        >
          <form onSubmit={handleTransitionSubmit} className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed">
              <strong>Workflow Transition:</strong> Changing case status from <strong>{currentStep}</strong> to{' '}
              <strong>{targetStep}</strong> requires a mandatory factual reason recorded into the immutable audit log.
            </div>

            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Mandatory Reason for Status Change <span className="text-red-600">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={transitionReason}
                onChange={(e) => setTransitionReason(e.target.value)}
                placeholder={`State specific grounds for transitioning this case to ${targetStep}...`}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {targetStep === 'Escalated' && (
              <div>
                <label className="block text-2xs font-bold uppercase tracking-wider text-red-700 mb-1 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5" />
                  Second Reviewer (Supervisory Cell) <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={secondReviewer}
                  onChange={(e) => setSecondReviewer(e.target.value)}
                  className="w-full p-2 text-xs border border-red-300 rounded text-slate-900 bg-red-50/30"
                />
                <p className="text-3xs text-slate-500 mt-0.5">
                  Designated Senior Supervisory Auditor required for formal escalation under state audit manual.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsTransitionModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !transitionReason.trim()}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded disabled:opacity-50"
              >
                {isSubmitting ? 'Transitioning...' : `Confirm Transition to ${targetStep}`}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Auditor Disposition Modal (DECIDE PHASE) */}
      {isDispositionModalOpen && (
        <Modal
          title={`Record Auditor Disposition: ${dispositionChoice}`}
          isOpen={isDispositionModalOpen}
          onClose={() => setIsDispositionModalOpen(false)}
        >
          <form onSubmit={handleDispositionSubmit} className="space-y-4">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-xs text-blue-900 leading-relaxed">
              <strong>Supervised Feedback Loop:</strong> Recording this disposition establishes an immutable training label in PostgreSQL used to recalibrate the forensic anomaly engine.
            </div>

            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Factual Rationale / Grounds <span className="text-red-600">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={dispositionReason}
                onChange={(e) => setDispositionReason(e.target.value)}
                placeholder={`Provide factual audit rationale for classifying this tender as ${dispositionChoice}...`}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-2xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                Additional Auditor Reference Notes (Optional)
              </label>
              <input
                type="text"
                value={dispositionNotes}
                onChange={(e) => setDispositionNotes(e.target.value)}
                placeholder="e.g. Verified with Gazette Notification No. 104/2026"
                className="w-full p-2 text-xs border border-slate-300 rounded text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsDispositionModalOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || dispositionReason.trim().length < 5}
                className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded disabled:opacity-50"
              >
                {isSubmitting ? 'Recording Disposition...' : 'Commit Disposition to Feedback Loop'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
