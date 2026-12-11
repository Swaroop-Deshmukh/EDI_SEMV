'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { History, ShieldCheck, Activity, Play, Cpu, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAuditLogs, useModelDiagnostics, usePipelineRuns, useTriggerPipelineRun } from '@/api/hooks';
import { SYSTEM_USERS } from '@/types';

type SettingsTab = 'pipeline' | 'audit' | 'security' | 'technical';

function SettingsContent() {
  const params = useSearchParams();
  const initialTab = (params.get('tab') as SettingsTab) || 'pipeline';
  const [tab, setTab] = useState<SettingsTab>(
    ['pipeline', 'audit', 'security', 'technical'].includes(initialTab) ? initialTab : 'pipeline'
  );

  const { currentUser, activeRole } = useAuth();
  const { data: pipelineData, isLoading: runsLoading } = usePipelineRuns({ page_size: 15 });
  const triggerRun = useTriggerPipelineRun();
  const [auditSearch, setAuditSearch] = useState('');
  const { data: auditData, isLoading: auditLoading } = useAuditLogs({
    page_size: 25,
    action: auditSearch.trim() || undefined,
  });
  const { data: diagnostics } = useModelDiagnostics();

  const canAdmin = activeRole === 'Administrator' || activeRole === 'Senior Auditor';

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs space-y-4">
        <div>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Administration &amp; Governance
          </span>
          <h1 className="text-lg font-bold text-slate-900 mt-1">Settings, Security &amp; Audit Logs</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Consolidated portal settings: scheduled pipeline runs, immutable system audit trail, RBAC security, and technical stack audit.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3" role="tablist">
          {[
            { key: 'pipeline' as const, label: 'Pipeline History', icon: Activity },
            { key: 'audit' as const, label: 'System Audit Log', icon: History },
            { key: 'security' as const, label: 'Security & Users', icon: ShieldCheck },
            { key: 'technical' as const, label: 'Technical Stack', icon: Cpu },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#0F3264] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* PIPELINE TAB */}
      {tab === 'pipeline' && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Ingestion &amp; Scoring Pipeline Runs</h2>
              <p className="text-[11px] text-slate-500">Tracked in PostgreSQL <code className="font-mono">pipeline_runs</code> table</p>
            </div>
            {canAdmin && (
              <button
                type="button"
                onClick={() => triggerRun.mutate()}
                disabled={triggerRun.isPending}
                className="btn btn-primary"
              >
                <Play className="h-3.5 w-3.5" />
                {triggerRun.isPending ? 'Running...' : 'Run Pipeline Now'}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Trigger</th>
                  <th>Status</th>
                  <th className="text-right">Ingested</th>
                  <th className="text-right">Scored</th>
                  <th className="text-right">Anomalies</th>
                  <th className="text-right">Duration</th>
                  <th>Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {runsLoading ? (
                  <tr><td colSpan={8} className="p-8 text-center text-slate-500">Loading pipeline runs...</td></tr>
                ) : (pipelineData?.items || []).length === 0 ? (
                  <tr><td colSpan={8} className="p-8 text-center text-slate-500">No pipeline runs recorded yet.</td></tr>
                ) : (
                  (pipelineData?.items || []).map((r: any) => (
                    <tr key={r.run_id}>
                      <td className="font-mono text-[11px] text-slate-700">{String(r.run_id).slice(0, 8)}</td>
                      <td className="uppercase text-[11px] font-semibold">{r.trigger_type}</td>
                      <td>
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${r.status === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="text-right font-mono">{r.records_ingested?.toLocaleString('en-IN') ?? '—'}</td>
                      <td className="text-right font-mono">{r.records_scored?.toLocaleString('en-IN') ?? '—'}</td>
                      <td className="text-right font-mono">{r.anomalies_detected?.toLocaleString('en-IN') ?? '—'}</td>
                      <td className="text-right font-mono">{r.duration_seconds != null ? `${Number(r.duration_seconds).toFixed(2)}s` : '—'}</td>
                      <td className="font-mono text-[11px] text-slate-500">{r.started_at ? new Date(r.started_at).toLocaleString('en-IN') : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter audit log by action (e.g. INVESTIGATION_CREATED, LABEL_CREATED)..."
              className="field"
            />
          </div>
          <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left gov-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Entity ID</th>
                    <th>User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {auditLoading ? (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-500">Loading audit logs...</td></tr>
                  ) : (auditData?.items || []).length === 0 ? (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-500">No audit events recorded (or requires Senior Auditor / Admin role).</td></tr>
                  ) : (
                    (auditData?.items || []).map((a) => (
                      <tr key={a.log_id}>
                        <td className="font-mono text-[11px] text-slate-500">{new Date(a.created_at).toLocaleString('en-IN')}</td>
                        <td className="font-mono font-semibold text-[#0F3264]">{a.action}</td>
                        <td>{a.entity_type}</td>
                        <td className="font-mono text-[11px] text-slate-600">{a.entity_id}</td>
                        <td className="text-slate-700">{a.user_email || a.user_id || 'System'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECURITY & USERS TAB */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900">Active Session &amp; RBAC Policy</h2>
            <div className="space-y-1.5 text-slate-700">
              <div><strong>Signed In User:</strong> {currentUser.name} ({currentUser.email})</div>
              <div><strong>Active Role:</strong> {activeRole}</div>
              <div><strong>Department:</strong> {currentUser.department || '—'}</div>
              <div><strong>Password Hashing:</strong> PBKDF2-HMAC-SHA256</div>
              <div><strong>PII Protection:</strong> Role-based masking on tax IDs and public endpoints</div>
              <div><strong>Append-Only Guards:</strong> PostgreSQL triggers prevent <code className="font-mono">UPDATE</code>/<code className="font-mono">DELETE</code> on <code className="font-mono">audit_log</code> and <code className="font-mono">auditor_labels</code></div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#0F3264]" />
              Demo Personas Directory
            </h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded">
              {SYSTEM_USERS.map((u) => (
                <div key={u.id} className="p-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{u.name}</div>
                    <div className="text-[11px] text-slate-500">{u.email} · {u.employeeId}</div>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">{u.role}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TECHNICAL STACK TAB */}
      {tab === 'technical' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Verified Implementation Stack &amp; Data Scope</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded border border-slate-200 bg-slate-50 p-3.5 space-y-1">
              <div className="font-bold text-slate-900">Active Modules</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                <li>ML Anomaly Model: scikit-learn IsolationForest (18 model features, 24 engineered features)</li>
                <li>Explainability: SHAP TreeExplainer top drivers</li>
                <li>Retraining Challenger: HistGradientBoostingClassifier (requires &gt;= 200 verified labels)</li>
                <li>Forensics: Benford&apos;s Law first-digit deviation &amp; statutory threshold splitting</li>
                <li>OCR: Tesseract CLI for PNG/JPG + stdlib PDF text-stream extraction &amp; CSV parser</li>
              </ul>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50 p-3.5 space-y-1">
              <div className="font-bold text-amber-900">Modules Not Implemented / Data Blockers</div>
              <ul className="list-disc pl-4 space-y-1 text-amber-900">
                <li>XGBoost: Not used (replaced by scikit-learn IsolationForest + HistGradientBoostingClassifier)</li>
                <li>Neo4j: Not used (relationship graph runs on PostgreSQL SQLAlchemy queries + SVG viewer)</li>
                <li>Co-Bidding Rosters: Absent in Assam OCDS / World Bank award feed ({diagnostics?.data_coverage?.bids ?? 0} rows in bids)</li>
                <li>Beneficial Ownership / DIN / Bank IFSC: Absent in public OCDS feed (shown as Insufficient Data)</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Settings...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
