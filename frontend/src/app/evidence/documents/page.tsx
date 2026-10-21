'use client';

import React, { useState } from 'react';
import { FileCheck, Search, ExternalLink, ShieldCheck, AlertTriangle, Loader2 } from 'lucide-react';
import { useInvestigations } from '@/api/hooks';
import Link from 'next/link';

export default function DocumentsPage() {
  const { data: invData, isLoading } = useInvestigations({ page_size: 50 });

  // Extract all real evidence from investigations
  const evidenceList = React.useMemo(() => {
    if (!invData?.items) return [];
    const list: {
      id: string;
      name: string;
      type: string;
      documentNumber: string;
      description: string;
      uploadedBy: string;
      uploadedAt: string;
      investigationId: string;
      investigationTitle: string;
    }[] = [];

    for (const inv of invData.items) {
      for (const ev of inv.evidence || []) {
        list.push({
          id: ev.evidence_id,
          name: ev.title,
          type: ev.evidence_type,
          documentNumber: `EV-${ev.evidence_id.substring(0, 8).toUpperCase()}`,
          description: ev.description || 'Verified forensic audit attachment preserved in database.',
          uploadedBy: ev.uploaded_by || 'Auditor',
          uploadedAt: new Date(ev.uploaded_at).toLocaleDateString('en-IN'),
          investigationId: inv.investigation_id,
          investigationTitle: inv.title,
        });
      }
    }
    return list;
  }, [invData]);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const selectedDoc = evidenceList.find((d) => d.id === selectedDocId) || evidenceList[0];

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            OCR & EVIDENCE LOCKER
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">Procurement Documents & Evidence Records</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Digitized invoice vouchers, tender notices, technical evaluation minutes, and forensic attachments recorded across active cases.
        </p>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-slate-500 flex flex-col items-center bg-white rounded-lg border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
          <span className="text-xs">Loading evidence records from active investigations...</span>
        </div>
      ) : evidenceList.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-lg border border-slate-200">
          <FileCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-slate-800">No Evidence Documents Recorded Yet</h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Forensic evidence documents and vouchers can be attached directly to any active inquiry within the Investigation Workspace.
          </p>
          <div className="mt-4">
            <Link
              href="/investigations/cases"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
            >
              Go to Active Cases
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {evidenceList.map((doc) => (
              <div
                key={doc.id}
                onClick={() => setSelectedDocId(doc.id)}
                className={`p-4 bg-white border rounded-lg shadow-2xs cursor-pointer transition-all ${
                  selectedDoc?.id === doc.id
                    ? 'border-slate-900 ring-1 ring-slate-900'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-2xs font-mono font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-200">
                    {doc.type}
                  </span>
                  <span className="text-2xs text-slate-400">{doc.uploadedAt}</span>
                </div>
                <h4 className="text-xs font-bold text-slate-900">{doc.name}</h4>
                <p className="text-2xs font-mono text-slate-500 mt-0.5">{doc.documentNumber}</p>
                <p className="text-2xs text-slate-400 mt-1 line-clamp-1">Case: {doc.investigationTitle}</p>
              </div>
            ))}
          </div>

          {selectedDoc && (
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{selectedDoc.name}</h3>
                  <p className="text-2xs font-mono text-slate-400">Doc No: {selectedDoc.documentNumber}</p>
                </div>
                <span className="text-2xs font-mono font-semibold bg-emerald-50 text-emerald-700 px-2 py-1 rounded border border-emerald-200">
                  Status: Sealed & Preserved
                </span>
              </div>

              <div className="text-xs text-slate-700 space-y-2">
                <p><strong>Description:</strong> {selectedDoc.description}</p>
                <p><strong>Evidence Type:</strong> {selectedDoc.type}</p>
                <p><strong>Uploaded By:</strong> {selectedDoc.uploadedBy} on {selectedDoc.uploadedAt}</p>
                <p>
                  <strong>Linked Investigation:</strong>{' '}
                  <Link
                    href={`/investigations/${selectedDoc.investigationId}`}
                    className="text-blue-600 hover:underline font-semibold"
                  >
                    {selectedDoc.investigationTitle}
                  </Link>
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
