'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Upload,
  FileSearch,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Loader2,
  FileCheck,
  Paperclip,
} from 'lucide-react';
import {
  useAddInvestigationEvidence,
  useAnalyzeDocument,
  useDocumentSamples,
  useInvestigations,
  useTenders,
} from '@/api/hooks';
import { DocumentAnalyzeResponse } from '@/api/types';

function DocCheckBadge({ status }: { status: 'Flagged' | 'No Flag' | 'Insufficient Data' }) {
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

function DocumentAnalysisContent() {
  const searchParams = useSearchParams();
  const initialTenderId = searchParams.get('tender_id') || '';

  const [selectedTenderId, setSelectedTenderId] = useState(initialTenderId);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [result, setResult] = useState<DocumentAnalyzeResponse | null>(null);
  const [editableFields, setEditableFields] = useState<Record<string, string>>({});
  const [verifiedMessage, setVerifiedMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const { data: tendersData } = useTenders({ page_size: 25, sort_by: 'risk_score', sort_order: 'desc' });
  const { data: samplesData } = useDocumentSamples(12);
  const { data: invData } = useInvestigations({ page_size: 20 });
  const analyzeMutation = useAnalyzeDocument();
  const attachEvidenceMutation = useAddInvestigationEvidence();
  const [targetCaseId, setTargetCaseId] = useState('');
  const [attachMsg, setAttachMsg] = useState<string | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploadError(null);
    setVerifiedMessage(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const b64 = String(reader.result || '');
        const res: DocumentAnalyzeResponse = await analyzeMutation.mutateAsync({
          filename: selectedFile.name,
          content_base64: b64,
          tender_id: selectedTenderId || undefined,
        });
        setResult(res);
        setEditableFields({
          vendor_name: res.extracted_fields.vendor_name || '',
          invoice_number: res.extracted_fields.invoice_number || '',
          invoice_date: res.extracted_fields.invoice_date || '',
          gstin: res.extracted_fields.gstin || '',
          pan: res.extracted_fields.pan || '',
          total_amount: res.extracted_fields.total_amount !== null && res.extracted_fields.total_amount !== undefined ? String(res.extracted_fields.total_amount) : '',
          currency: res.extracted_fields.currency || '',
        });
      } catch (err: any) {
        setUploadError(err?.message || 'Document analysis failed.');
      }
    };
    reader.readAsDataURL(selectedFile);
  };

  const evidenceDocs = React.useMemo(() => {
    const items: Array<{ id: string; title: string; type: string; invTitle: string }> = [];
    for (const inv of invData?.items || []) {
      for (const ev of inv.evidence || []) {
        items.push({ id: ev.evidence_id, title: ev.title, type: ev.evidence_type, invTitle: inv.title });
      }
    }
    return items;
  }, [invData]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs">
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
          OCR &amp; Invoice Verification
        </span>
        <h1 className="text-lg font-bold text-slate-900 mt-1">Document Analysis</h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Upload an invoice or tender document (PNG/JPG via Tesseract OCR, digital PDF text extraction, or CSV/TXT/JSON) to extract fields, verify values, and run automated document risk checks.
        </p>
      </div>

      {/* Upload Form */}
      <form onSubmit={handleAnalyze} className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Upload Document (PDF, PNG, JPG, CSV, TXT, JSON)
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.bmp,.tif,.tiff,.csv,.txt,.json"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="field py-1.5"
              required
            />
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Link to Tender Notice (Optional, for Inflated Invoice Check)
            </label>
            <select
              value={selectedTenderId}
              onChange={(e) => setSelectedTenderId(e.target.value)}
              className="field"
            >
              <option value="">None (Standalone Document Check)</option>
              {(tendersData?.items || []).map((t) => (
                <option key={t.tender_id} value={t.tender_id}>
                  {t.ocid} — {t.title.slice(0, 50)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button type="submit" disabled={!selectedFile || analyzeMutation.isPending} className="btn btn-primary w-full">
              {analyzeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span>{analyzeMutation.isPending ? 'Analyzing...' : 'Analyze'}</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{uploadError}</div>
        )}
      </form>

      {/* Extraction & Risk Check Results */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Extracted Fields Verification */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Extracted Fields Verification</h2>
                <p className="text-[11px] text-slate-500">
                  File: {result.filename} · Method: <code className="font-mono">{result.extraction_method}</code>
                </p>
              </div>
              <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-800 border border-blue-200">
                {result.tesseract_available ? 'Tesseract Ready' : 'Tesseract Missing'}
              </span>
            </div>

            {result.blocker && (
              <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Extraction Notice:</strong> {result.blocker}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { key: 'vendor_name', label: 'Vendor / Supplier Name' },
                { key: 'invoice_number', label: 'Invoice / Bill Number' },
                { key: 'invoice_date', label: 'Invoice Date' },
                { key: 'gstin', label: 'GSTIN' },
                { key: 'pan', label: 'PAN' },
                { key: 'total_amount', label: 'Total Amount' },
                { key: 'currency', label: 'Currency' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">{f.label}</label>
                  <input
                    type="text"
                    value={editableFields[f.key] ?? ''}
                    onChange={(e) => setEditableFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder="Not extracted"
                    className="field"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              {verifiedMessage ? (
                <span className="text-xs font-semibold text-emerald-700">{verifiedMessage}</span>
              ) : (
                <span className="text-[11px] text-slate-400">Review or correct any OCR field before logging</span>
              )}
              <button
                type="button"
                onClick={() => setVerifiedMessage('Extracted fields verified by auditor in current session.')}
                className="btn btn-ghost"
              >
                <FileCheck className="h-3.5 w-3.5" />
                Confirm Fields
              </button>
            </div>

            {/* Attach as Case Evidence */}
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-600">Attach to Investigation Case</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={targetCaseId}
                  onChange={(e) => setTargetCaseId(e.target.value)}
                  className="field flex-1"
                  aria-label="Select investigation case"
                >
                  <option value="">Select an open investigation case...</option>
                  {(invData?.items || []).map((inv) => (
                    <option key={inv.investigation_id} value={inv.investigation_id}>
                      {inv.investigation_id.slice(0, 8).toUpperCase()} — {inv.title.slice(0, 45)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!targetCaseId || attachEvidenceMutation.isPending}
                  onClick={async () => {
                    if (!targetCaseId || !result) return;
                    setAttachMsg(null);
                    await attachEvidenceMutation.mutateAsync({
                      id: targetCaseId,
                      data: {
                        title: result.filename,
                        evidence_type: result.extraction_method,
                        description: `Vendor: ${editableFields.vendor_name || 'N/A'} | Invoice: ${editableFields.invoice_number || 'N/A'} | Total: ${editableFields.total_amount || 'N/A'} ${editableFields.currency || ''}`.trim(),
                      },
                    });
                    setAttachMsg('Evidence attached to investigation case.');
                  }}
                  className="btn btn-primary shrink-0"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  {attachEvidenceMutation.isPending ? 'Attaching...' : 'Attach Evidence'}
                </button>
              </div>
              {attachMsg && <p className="text-xs font-medium text-emerald-700">{attachMsg}</p>}
            </div>
          </div>

          {/* Document Risk Checks & Text Preview */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Document Risk Checks</h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded">
              {result.risk_checks.map((chk) => (
                <div key={chk.name} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{chk.name}</span>
                    <DocCheckBadge status={chk.status} />
                  </div>
                  <p className="text-slate-600">{chk.evidence}</p>
                </div>
              ))}
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Extracted Text Preview</div>
              <pre className="max-h-44 overflow-auto rounded border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
                {result.extracted_text_preview || 'No text extracted.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Collapsed OCR Benchmark Samples + Saved Case Evidence */}
      <details className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <summary className="cursor-pointer px-5 py-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
          OCR Benchmark Results &amp; Saved Case Evidence ({evidenceDocs.length})
          {samplesData?.eval_summary?.evaluated_count
            ? ` — RVL-CDIP (${samplesData.eval_summary.evaluated_count} invoices, Mean Similarity: ${((samplesData.eval_summary.mean_similarity || 0) * 100).toFixed(1)}%)`
            : ''}
        </summary>
        <div className="border-t border-slate-200 p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 overflow-x-auto border border-slate-200 rounded">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Extracted Vendor</th>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(samplesData?.samples || []).map((s: any) => (
                  <tr key={s.record_id}>
                    <td className="font-mono text-[11px] text-slate-600">{s.filename}</td>
                    <td className="text-slate-900 max-w-[200px] truncate">{s.vendor_name || '—'}</td>
                    <td className="font-mono text-slate-700">{s.invoice_number || '—'}</td>
                    <td className="font-mono text-slate-600">{s.invoice_date || '—'}</td>
                    <td className="text-right font-mono text-slate-800">
                      {s.total_amount ? `${s.currency || ''} ${s.total_amount}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-4 space-y-2">
            <h2 className="text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
              <FileSearch className="h-3.5 w-3.5 text-[#0F3264]" />
              Saved Case Evidence ({evidenceDocs.length})
            </h2>
            {evidenceDocs.length === 0 ? (
              <p className="text-xs text-slate-500">No evidence attachments recorded in investigation cases yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {evidenceDocs.map((ev) => (
                  <div key={ev.id} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <div className="font-semibold text-slate-900">{ev.title}</div>
                    <div className="text-[10px] text-slate-500">{ev.type} · {ev.invTitle}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}

export default function DocumentAnalysisPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Document Analysis...</div>}>
      <DocumentAnalysisContent />
    </Suspense>
  );
}
