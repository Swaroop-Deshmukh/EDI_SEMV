'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { FileBarChart, Download, ArrowRight, ShieldCheck, Printer, Loader2 } from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { exportCaseToPdf } from '@/utils/export';

export default function CaseReportsPage() {
  const { cases, isLoading } = useCases();
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const activeCase = cases.find((c) => c.id === selectedCaseId) || cases[0];

  const handleExportPdf = () => {
    if (activeCase) {
      exportCaseToPdf(activeCase);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              FORMAL AUDIT MEMORANDUM
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Executive Case Investigation Report</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Cryptographically formatted case summary dossier for submission to Vigilance / Executive Authority.
          </p>
        </div>

        {activeCase && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Dossier</span>
            </button>
            <button
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Official PDF</span>
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-slate-500 flex flex-col items-center bg-white rounded-lg border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
          <span className="text-xs">Loading investigation dossiers...</span>
        </div>
      ) : !activeCase ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-lg border border-slate-200">
          <FileBarChart className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-slate-800">No Active Case Dossiers Available</h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Formal investigation memoranda are generated once a case is initiated for an elevated risk notice.
          </p>
          <div className="mt-4">
            <Link
              href="/investigations/create-case"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
            >
              Initiate New Investigation
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {cases.length > 1 && (
            <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700">Select Dossier:</span>
              <select
                value={activeCase.id}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="text-xs border border-slate-300 rounded px-2.5 py-1 text-slate-900 focus:ring-2 focus:ring-slate-900"
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caseNumber} - {c.title.substring(0, 50)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-8 shadow-2xs space-y-6 max-w-4xl mx-auto">
            <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
              <div>
                <div className="text-2xs font-bold uppercase tracking-widest text-slate-500">
                  STATE PUBLIC PROCUREMENT AUDIT DIRECTORATE
                </div>
                <h1 className="text-base font-bold text-slate-900 mt-1">
                  SPECIAL AUDIT INVESTIGATION MEMORANDUM
                </h1>
                <p className="text-2xs font-mono text-slate-500 mt-0.5">
                  Case Ref: {activeCase.caseNumber} • Tender ID: {activeCase.primaryContractNumber}
                </p>
              </div>
              <div className="text-right text-2xs font-mono">
                <div>DATE: {activeCase.createdAt}</div>
                <div className="text-red-700 font-bold uppercase">STATUS: {activeCase.status}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Procuring Entity</span>
                <span className="font-semibold text-slate-900">{activeCase.buyerName || 'Procuring Authority'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <span className="text-2xs text-slate-400 uppercase font-mono block">Assigned Officer</span>
                <span className="font-semibold text-slate-900">
                  {activeCase.assignedAuditorName} ({activeCase.assignedAuditorRole})
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">1. Summary of Identified Risk Indicators</h3>
              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded border border-slate-200">
                {activeCase.summary}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">2. Auditor Notes & Logged Chronology</h3>
              {activeCase.notes.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No notes logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeCase.notes.map((n) => (
                    <div key={n.id} className="p-2.5 bg-slate-50 rounded border border-slate-200 text-xs">
                      <div className="flex justify-between text-2xs text-slate-400 mb-1">
                        <span>{n.authorName} ({n.authorRole})</span>
                        <span>{n.timestamp}</span>
                      </div>
                      <p className="text-slate-800">{n.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">3. Recommended Action</h3>
              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded border border-slate-200">
                {activeCase.recommendedAction || 'Conduct detailed audit of procurement timeline and verify milestone deliveries.'}
              </p>
            </div>

            <div className="pt-6 border-t border-slate-200 flex justify-between text-xs text-slate-500">
              <div>
                <p className="font-semibold text-slate-800">{activeCase.assignedAuditorName}</p>
                <p className="text-2xs">Reporting Audit Officer</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-slate-800">State Vigilance Review Cell</p>
                <p className="text-2xs">Official Clearance Authority</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
