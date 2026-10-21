'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Briefcase, PlusCircle, Search, ArrowRight, ShieldCheck, Clock, FileText, Loader2 } from 'lucide-react';
import { useCases } from '@/context/CaseContext';
import { useAuth } from '@/context/AuthContext';
import { RiskBadge } from '@/components/common/RiskBadge';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function CasesPage() {
  const { cases, isLoading } = useCases();
  const { currentUser, activeRole } = useAuth();
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [search, setSearch] = useState('');

  const filtered = cases.filter((c) => {
    if (filterStatus !== 'ALL') {
      const match = c.status.toLowerCase().replace(/_/g, ' ') === filterStatus.toLowerCase().replace(/_/g, ' ');
      if (!match) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.caseNumber.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.vendorName && c.vendorName.toLowerCase().includes(q)) ||
        c.primaryContractNumber.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              CASE MANAGEMENT
            </span>
            <span className="text-2xs font-mono text-slate-400">Active Cases: {cases.length}</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Investigation Case Dossiers</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Official inquiry case files, evidentiary lockers, chronological audit logs, and senior escalations.
          </p>
        </div>

        <Link
          href="/investigations/create-case"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Create New Case</span>
        </Link>
      </div>

      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Case ID, notice OCID, or keywords..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:ring-2 focus:ring-slate-900 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800 focus:ring-2 focus:ring-slate-900"
          >
            <option value="ALL">All Case Statuses</option>
            <option value="NEW">Open / New</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ESCALATED">Escalated</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-slate-500 flex flex-col items-center bg-white rounded-lg border border-slate-200">
          <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
          <span className="text-xs">Loading active cases from database...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-slate-500 bg-white rounded-lg border border-slate-200 space-y-3">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
          <h4 className="text-sm font-semibold text-slate-800">No Cases Found</h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {cases.length === 0
              ? 'No formal investigation dossiers initiated yet. Open an investigation directly from any elevated risk notice.'
              : 'No cases match the specified status or search filter.'}
          </p>
          <div className="mt-4">
            <Link
              href="/investigations/create-case"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
            >
              Initiate First Case
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((cs) => (
            <div
              key={cs.id}
              className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs hover:border-slate-300 transition-all space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded">
                    {cs.caseNumber}
                  </span>
                  <RiskBadge
                    score={cs.riskScore}
                    level={
                      String(cs.priority || '').toUpperCase() === 'CRITICAL' || String(cs.priority || '').toUpperCase() === 'URGENT'
                        ? 'CRITICAL'
                        : String(cs.priority || '').toUpperCase() === 'HIGH'
                        ? 'HIGH'
                        : String(cs.priority || '').toUpperCase() === 'LOW'
                        ? 'LOW'
                        : 'MEDIUM'
                    }
                  />
                  <StatusBadge status={cs.status} />
                </div>
                <div className="text-2xs text-slate-400 font-mono">
                  Created: {cs.createdAt} • Updated: {cs.lastUpdatedAt}
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <h3 className="text-sm font-bold text-slate-900">{cs.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{cs.summary}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-slate-500 pt-1">
                    <span>
                      Authority: <strong className="text-slate-800">{cs.buyerName || 'Procuring Authority'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Target Notice: <strong className="font-mono text-slate-800">{cs.primaryContractNumber}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Assigned: <strong className="text-slate-800">{cs.assignedAuditorName} ({cs.assignedAuditorRole})</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Evidence Files: <strong className="text-purple-700 font-mono">{cs.evidenceItems.length} items</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/investigations/${cs.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
                  >
                    <span>Open Case Dossier</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
