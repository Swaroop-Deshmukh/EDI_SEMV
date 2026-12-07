'use client';

import React from 'react';
import { History, Shield, CheckCircle2, Loader2 } from 'lucide-react';
import { useInvestigations, useAuditLogs } from '@/api/hooks';

export default function AuditLogPage() {
  const { data: auditLogData, isLoading: isAuditLoading } = useAuditLogs({ page_size: 50 });
  const { data: invData, isLoading: isInvLoading } = useInvestigations({ page_size: 50 });

  const isLoading = isAuditLoading && isInvLoading;

  // Derive audit stream from real audit logs or investigations
  const auditEntries = React.useMemo(() => {
    if (auditLogData?.items && auditLogData.items.length > 0) {
      return auditLogData.items.map((log) => ({
        id: `LOG-${log.log_id.substring(0, 8)}`,
        timestamp: new Date(log.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        userName: log.user_name || log.user_email || 'System Process',
        userRole: log.user_email?.includes('admin') ? 'Administrator' : log.user_email?.includes('senior') ? 'Senior Auditor' : 'Auditor',
        action: log.action,
        resourceId: `${log.entity_type.toUpperCase()}-${log.entity_id.substring(0, 8)}`,
        details: log.changes ? JSON.stringify(log.changes) : `Action ${log.action} recorded on ${log.entity_type}`,
        status: 'COMMITTED',
      }));
    }

    if (!invData?.items) return [];
    const entries: {
      id: string;
      timestamp: string;
      userName: string;
      userRole: string;
      action: string;
      resourceId: string;
      details: string;
      status: string;
    }[] = [];

    for (const inv of invData.items) {
      entries.push({
        id: `EV-${inv.investigation_id.substring(0, 8)}`,
        timestamp: new Date(inv.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        userName: inv.opened_by || 'Auditor',
        userRole: 'Audit Officer',
        action: 'CASE_INITIATED',
        resourceId: `TENDER-${inv.tender_id.substring(0, 8)}`,
        details: `Investigation dossier created for tender: ${inv.title}`,
        status: 'SUCCESS',
      });

      for (const n of inv.notes || []) {
        entries.push({
          id: `EV-${n.note_id.substring(0, 8)}`,
          timestamp: new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
          userName: n.author_name || 'Auditor',
          userRole: 'Forensic Officer',
          action: 'NOTE_ATTACHED',
          resourceId: `CASE-${inv.investigation_id.substring(0, 8)}`,
          details: n.content.substring(0, 100),
          status: 'COMMITTED',
        });
      }

      for (const ev of inv.evidence || []) {
        entries.push({
          id: `EV-${ev.evidence_id.substring(0, 8)}`,
          timestamp: new Date(ev.uploaded_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
          userName: ev.uploaded_by || 'Auditor',
          userRole: 'Evidence Custodian',
          action: 'EVIDENCE_RECORDED',
          resourceId: `CASE-${inv.investigation_id.substring(0, 8)}`,
          details: `Preserved [${ev.evidence_type}]: ${ev.title}`,
          status: 'SEALED',
        });
      }
    }

    return entries;
  }, [auditLogData, invData]);

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            AUDIT TRAIL
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">System Security & Access Audit Log</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Immutable event stream capturing all authentication, dossier inspection, and escalation events committed to PostgreSQL.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
            <span className="text-xs">Loading immutable audit logs...</span>
          </div>
        ) : auditEntries.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Shield className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800">No Investigation Audit Events Yet</h4>
            <p className="text-xs text-slate-500 mt-1">
              Events are immutably logged to the database whenever investigations, notes, or evidence are submitted.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Event ID & Time</th>
                  <th>Auditor / User</th>
                  <th>Action Type</th>
                  <th>Resource Target</th>
                  <th>Action Details</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditEntries.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td>
                      <span className="font-mono font-bold text-xs text-slate-900 block">{log.id}</span>
                      <span className="font-mono text-2xs text-slate-400">{log.timestamp}</span>
                    </td>
                    <td>
                      <span className="font-semibold text-xs text-slate-900 block">{log.userName}</span>
                      <span className="text-2xs text-slate-500">{log.userRole}</span>
                    </td>
                    <td>
                      <span className="text-2xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="font-mono text-xs font-semibold text-slate-800">{log.resourceId}</td>
                    <td className="text-xs text-slate-600 max-w-xs">{log.details}</td>
                    <td>
                      <span className="text-2xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
