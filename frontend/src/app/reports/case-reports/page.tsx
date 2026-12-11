'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FileBarChart, Download, Printer, Loader2, Send } from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { useAddInvestigationNote, useUpdateInvestigation } from '@/api/hooks';
import { exportCaseToPdf, exportToCsv } from '@/utils/export';
import { formatInrCrore, formatRiskScore } from '@/utils/format';
import { StatusBadge } from '@/components/common/StatusBadge';
import { InvestigationStatus } from '@/api/types';

function AuditReportsContent() {
  const params = useSearchParams();
  const initialCaseId = params.get('case_id');

  const { cases, isLoading } = useCases();
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId);
  const [noteInput, setNoteInput] = useState('');
  const [findingInput, setFindingInput] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const updateInv = useUpdateInvestigation();
  const addNote = useAddInvestigationNote();

  const activeCase = cases.find((c) => c.id === selectedCaseId) || cases[0];

  const handleExportCsv = () => {
    const headers = ['Case Number', 'Title', 'Tender OCID', 'Department', 'Status', 'Priority', 'Risk Score', 'Created'];
    const rows = cases.map((c) => [
      c.caseNumber,
      c.title,
      c.primaryContractNumber,
      c.buyerName || 'N/A',
      c.status,
      c.priority,
      c.riskScore ? c.riskScore.toFixed(1) : 'Not Scored',
      c.createdAt,
    ]);
    exportToCsv('audit_reports_summary.csv', headers, rows);
  };

  const handleStatusChange = async (newStatus: InvestigationStatus) => {
    if (!activeCase) return;
    setStatusFeedback(null);
    await updateInv.mutateAsync({ id: activeCase.id, data: { status: newStatus } });
    setStatusFeedback(`Case status updated to ${newStatus}.`);
  };

  const handleSaveFindings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !findingInput.trim()) return;
    await updateInv.mutateAsync({ id: activeCase.id, data: { finding_summary: findingInput.trim() } });
    setFindingInput('');
    setStatusFeedback('Audit findings updated.');
  };

  const handleAddRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !noteInput.trim()) return;
    await addNote.mutateAsync({ id: activeCase.id, data: { content: noteInput.trim() } });
    setNoteInput('');
    setStatusFeedback('Auditor remark appended.');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Official Audit Dossier
          </span>
          <h1 className="text-lg font-bold text-slate-900 mt-1">Audit Reports &amp; Findings</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Review investigation cases, record auditor remarks and final findings, and export PDF or CSV audit memoranda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleExportCsv} disabled={cases.length === 0} className="btn btn-ghost">
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {activeCase && (
            <>
              <button onClick={() => window.print()} className="btn btn-ghost">
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button onClick={() => exportCaseToPdf(activeCase)} className="btn btn-primary">
                <Download className="w-3.5 h-3.5" />
                Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 flex flex-col items-center text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#0F3264] mb-2" />
          <span className="text-xs">Loading investigation cases...</span>
        </div>
      ) : !activeCase ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center space-y-3">
          <FileBarChart className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="text-sm font-bold text-slate-900">No Audit Cases Created Yet</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Open an investigation case from any tender&apos;s Risk Analysis view to generate findings, attach remarks, and export PDF/CSV reports.
          </p>
          <Link href="/risk-analysis" className="btn btn-primary">
            Go to Risk Analysis
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Case Selector List */}
          <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden lg:col-span-4 h-fit">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-700">
              Cases ({cases.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {cases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCaseId(c.id)}
                  className={`w-full text-left p-3.5 transition-colors hover:bg-slate-50 ${
                    activeCase.id === c.id ? 'bg-blue-50/70 border-l-4 border-l-[#0F3264]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#0F3264]">{c.caseNumber}</span>
                    <StatusBadge status={c.status} size="sm" />
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-1 line-clamp-1">{c.title}</div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                    Score: {c.riskScore ? `${c.riskScore.toFixed(1)}/100` : 'Not Scored'} · {c.createdAt}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Active Dossier Report */}
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8 space-y-5">
            <div className="border-b-2 border-[#0F3264] pb-4 flex flex-col sm:flex-row sm:justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Academic Prototype · Procurement Audit Memorandum
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-1">{activeCase.title}</h2>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Case Ref: {activeCase.caseNumber} · Tender OCID: {activeCase.primaryContractNumber}
                </p>
              </div>
              <div className="text-left sm:text-right text-xs space-y-1">
                <div className="font-mono text-slate-600">Created: {activeCase.createdAt}</div>
                <div className="font-mono font-bold text-[#0F3264]">
                  Tender Risk Score: {formatRiskScore(activeCase.riskScore || null)}
                </div>
              </div>
            </div>

            {statusFeedback && (
              <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {statusFeedback}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Department</span>
                <span className="font-semibold text-slate-900">{activeCase.buyerName}</span>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Status</span>
                <select
                  value={activeCase.status === 'NEW' ? 'Open' : activeCase.status === 'UNDER_REVIEW' ? 'Under Review' : activeCase.status === 'ESCALATED' ? 'Escalated' : 'Closed'}
                  onChange={(e) => handleStatusChange(e.target.value as InvestigationStatus)}
                  className="field mt-1 py-1"
                >
                  <option value="Open">Open</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Escalated">Escalated</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-500">Linked Tender</span>
                <Link href={`/procurement/contracts/${activeCase.primaryContractId}`} className="mt-1 inline-block font-semibold text-[#0F3264] hover:underline">
                  Open Risk Analysis &rarr;
                </Link>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <h3 className="font-bold uppercase text-[11px] text-slate-600">Case Summary &amp; Findings</h3>
              <p className="rounded border border-slate-200 bg-slate-50 p-3 text-slate-800">{activeCase.summary}</p>
              {activeCase.finalFindings && (
                <p className="rounded border border-amber-200 bg-amber-50 p-3 text-slate-900">
                  <strong>Recorded Findings:</strong> {activeCase.finalFindings}
                </p>
              )}
              <form onSubmit={handleSaveFindings} className="flex gap-2">
                <input
                  type="text"
                  value={findingInput}
                  onChange={(e) => setFindingInput(e.target.value)}
                  placeholder="Update formal finding summary..."
                  className="field"
                />
                <button type="submit" disabled={updateInv.isPending} className="btn btn-ghost shrink-0">
                  Save Finding
                </button>
              </form>
            </div>

            {/* Evidence & Auditor Remarks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-slate-600">Evidence ({activeCase.evidenceItems.length})</h3>
                {activeCase.evidenceItems.length === 0 ? (
                  <p className="text-xs text-slate-500">No evidence files attached.</p>
                ) : (
                  <div className="space-y-1.5">
                    {activeCase.evidenceItems.map((ev) => (
                      <div key={ev.id} className="rounded border border-slate-200 bg-slate-50 p-2 text-xs">
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        <div className="text-[10px] text-slate-500">{ev.type} · {ev.addedAt}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-slate-600">Auditor Remarks ({activeCase.notes.length})</h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {activeCase.notes.map((n) => (
                    <div key={n.id} className="rounded border border-slate-200 bg-slate-50 p-2 text-xs">
                      <p className="text-slate-800">{n.content}</p>
                      <div className="text-[10px] text-slate-400 mt-1">{n.authorName} · {n.timestamp}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddRemark} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add auditor remark..."
                    className="field"
                  />
                  <button type="submit" disabled={addNote.isPending} className="btn btn-primary shrink-0">
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AuditReportsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Audit Reports...</div>}>
      <AuditReportsContent />
    </Suspense>
  );
}
