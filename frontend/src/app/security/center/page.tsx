'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, KeyRound, Database, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/api/client';

function tokenExpiry(): Date | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('gov_auditor_token');
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? new Date(payload.exp * 1000) : null;
  } catch {
    return null;
  }
}

export default function SecurityCenterPage() {
  const { currentUser, activeRole } = useAuth();
  const me = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiClient.getMe() });
  const audit = useQuery({
    queryKey: ['audit-logs', 'summary'],
    queryFn: () => apiClient.getAuditLogs({ page: 1, page_size: 1 }),
    enabled: activeRole === 'Administrator',
    retry: false,
  });
  const expiry = tokenExpiry();

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            SECURITY
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">Security & Authorization Center</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Your verified session, the permissions the server grants it, and the audit trail&apos;s protection.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-lg shadow-2xs">
          <span className="text-2xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" /> Session
          </span>
          <span className="text-xs font-bold text-slate-900 mt-1 block">{currentUser.email}</span>
          <span className="text-2xs text-slate-500 mt-2 block">
            {expiry ? `Signed JWT, expires ${expiry.toLocaleString('en-IN')}` : 'No active token'}
          </span>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg shadow-2xs">
          <span className="text-2xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Role (server-verified)
          </span>
          <span className="text-xs font-bold text-slate-900 mt-1 block">
            {me.isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : me.data?.role ?? activeRole}
          </span>
          <span className="text-2xs text-slate-500 mt-2 block">{me.data?.department ?? currentUser.department}</span>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-lg shadow-2xs">
          <span className="text-2xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <Database className="w-3.5 h-3.5" aria-hidden="true" /> Audit trail
          </span>
          <span className="text-xs font-bold text-slate-900 mt-1 block">Append-only</span>
          <span className="text-2xs text-slate-500 mt-2 block">
            A PostgreSQL trigger rejects UPDATE and DELETE on audit_log.
            {audit.data ? ` ${audit.data.total.toLocaleString('en-IN')} entries recorded.` : ''}
          </span>
        </div>
      </div>

      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <h3 className="text-sm font-bold text-slate-900 mb-2">Permissions granted to this session</h3>
        {me.isLoading && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {me.isError && <p className="text-xs text-red-600">Could not load the session profile from the API.</p>}
        {me.data && (
          <div className="flex flex-wrap gap-1.5">
            {me.data.permissions.map((p) => (
              <span key={p} className="text-2xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                {p}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
