'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  FileSpreadsheet,
  Building2,
  Briefcase,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  FileCheck,
  History,
  Search,
  PlusCircle,
  ExternalLink,
  Layers,
  Loader2,
} from 'lucide-react';
import { useStatsOverview, useTenders } from '@/api/hooks';
import { useCases } from '@/context/CaseContext';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import { RiskBadge } from '@/components/common/RiskBadge';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function OverviewPage() {
  const { currentUser, activeRole } = useAuth();
  const { t } = useTranslation();
  const { data: statsData, isLoading: isStatsLoading } = useStatsOverview();
  const { cases } = useCases();

  const { data: elevatedTendersData, isLoading: isTendersLoading } = useTenders({
    risk_band: 'High',
    page_size: 5,
    sort_by: 'risk_score',
    sort_order: 'desc',
  });

  const kpis = statsData?.kpis || {
    total_tenders: 34232,
    total_estimated_value: 1021456000000,
    flagged_tenders_count: 118,
    high_risk_count: 117,
    critical_risk_count: 1,
    avg_risk_score: 29.28,
  };

  const riskDistribution = statsData?.risk_distribution || [];
  const trends = statsData?.trends || [];
  const elevatedTenders = elevatedTendersData?.items || [];

  return (
    <div className="space-y-6">
      {/* Top Welcome & Summary Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              EXECUTIVE AUDIT DASHBOARD
            </span>
            <span className="text-2xs font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              {t.systemReady}
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            Welcome, {currentUser.name} ({activeRole})
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Procurement monitoring active across{' '}
            <strong className="text-slate-900">{kpis.total_tenders.toLocaleString()} transactions</strong> (₹
            {(kpis.total_estimated_value / 1000000000000).toFixed(2)} Trillion volume).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/investigations/create-case"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{t.createCase}</span>
          </Link>

          <Link
            href="/procurement/contracts"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shadow-2xs"
          >
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.navTenders}</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-2xs font-mono uppercase text-slate-500">
            <span>{t.totalTenders}</span>
            <FileSpreadsheet className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900">
            {kpis.total_tenders.toLocaleString()}
          </div>
          <div className="text-2xs text-slate-400">Assam State Public Procurement System</div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-2xs font-mono uppercase text-slate-500">
            <span>{t.totalVolume}</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900">
            ₹{(kpis.total_estimated_value / 10000000).toFixed(0)} Cr
          </div>
          <div className="text-2xs text-slate-400">All fiscal contract years</div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-2xs font-mono uppercase text-red-700">
            <span>{t.elevatedRiskNotices}</span>
            <ShieldAlert className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-red-700">
            {kpis.flagged_tenders_count}
          </div>
          <div className="text-2xs text-slate-400">
            {kpis.critical_risk_count} Critical • {kpis.high_risk_count} High
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-2xs font-mono uppercase text-slate-500">
            <span>{t.averageRiskScore}</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900">
            {kpis.avg_risk_score.toFixed(1)}/100
          </div>
          <div className="text-2xs text-slate-400">Across full 34,232 dataset</div>
        </div>
      </div>

      {/* Risk Distribution Breakdown */}
      {riskDistribution.length > 0 && (
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            {t.riskDistribution}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {riskDistribution.map((r) => (
              <div key={r.band} className="p-3 bg-slate-50 rounded border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{r.band}</span>
                  <span className="font-mono text-2xs text-slate-400">{r.percentage}%</span>
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-1">
                  {r.count.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historical Fiscal Year Trends */}
      {trends.length > 0 && (
        <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            {t.historicalTrends} (Fiscal Year Breakdown)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left gov-table">
              <thead>
                <tr>
                  <th>Fiscal Period</th>
                  <th>Notices Processed</th>
                  <th>Total Estimated Value</th>
                  <th>Average Calibrated Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {trends.map((tr) => (
                  <tr key={tr.month}>
                    <td className="font-semibold font-mono text-slate-900">{tr.month}</td>
                    <td className="font-mono">{tr.tender_count.toLocaleString()} notices</td>
                    <td className="font-mono font-bold text-slate-800">
                      ₹{(tr.total_value / 10000000).toFixed(2)} Crores
                    </td>
                    <td className="font-mono">
                      <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-800">
                        {tr.avg_risk_score.toFixed(1)}/100
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Two Column Section: Live Elevated Risk Notices & Active Investigations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Elevated Risk Notices */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <span>Prioritized Anomaly Queue</span>
                </h3>
                <p className="text-2xs text-slate-500">Live notices with highest anomaly scores</p>
              </div>

              <Link
                href="/investigations/queue"
                className="text-2xs font-semibold text-slate-900 hover:underline flex items-center gap-1"
              >
                <span>View Full Queue</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="divide-y divide-slate-100 p-2">
              {isTendersLoading ? (
                <div className="p-8 text-center text-slate-400 flex flex-col items-center">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-600 mb-1" />
                  <span className="text-xs">Loading queue...</span>
                </div>
              ) : elevatedTenders.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">No elevated risk notices found.</div>
              ) : (
                elevatedTenders.map((item) => (
                  <div key={item.tender_id} className="p-3 hover:bg-slate-50 transition-colors rounded space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-2xs text-slate-500">{item.ocid}</span>
                      <RiskBadge score={Math.round(item.risk_score || 0)} level="HIGH" size="sm" />
                    </div>
                    <Link
                      href={`/procurement/contracts/${item.tender_id}`}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-700 block line-clamp-1"
                    >
                      {item.title}
                    </Link>
                    <div className="flex items-center justify-between text-2xs text-slate-500 pt-0.5">
                      <span>Buyer: {item.buyer_name || 'Procuring Authority'}</span>
                      <span className="font-mono font-bold text-slate-800">
                        ₹{((item.estimated_value || 0) / 100000).toFixed(1)} L
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
            <Link href="/procurement/contracts" className="text-xs font-semibold text-slate-800 hover:underline">
              Search All 34,232 Notices &rarr;
            </Link>
          </div>
        </div>

        {/* Active Investigation Cases */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-slate-800" />
                  <span>Active Investigation Dossiers</span>
                </h3>
                <p className="text-2xs text-slate-500">Live cases saved to PostgreSQL database</p>
              </div>

              <Link
                href="/investigations/cases"
                className="text-2xs font-semibold text-slate-900 hover:underline flex items-center gap-1"
              >
                <span>View All ({cases.length})</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="divide-y divide-slate-100 p-2">
              {cases.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <Briefcase className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs">No active cases initiated yet.</p>
                  <Link
                    href="/investigations/create-case"
                    className="inline-block text-2xs font-semibold text-slate-900 underline"
                  >
                    Initiate new investigation dossier
                  </Link>
                </div>
              ) : (
                cases.slice(0, 5).map((cs) => (
                  <div key={cs.id} className="p-3 hover:bg-slate-50 transition-colors rounded space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-2xs text-slate-900 font-bold bg-slate-100 px-1.5 py-0.2 rounded">
                        {cs.caseNumber}
                      </span>
                      <StatusBadge status={cs.status} size="sm" />
                    </div>
                    <Link
                      href={`/investigations/${cs.id}`}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-700 block line-clamp-1"
                    >
                      {cs.title}
                    </Link>
                    <div className="flex items-center justify-between text-2xs text-slate-500 pt-0.5">
                      <span>Assigned: {cs.assignedAuditorName}</span>
                      <span>{cs.evidenceItems.length} evidence file(s)</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
            <Link href="/investigations/cases" className="text-xs font-semibold text-slate-800 hover:underline">
              Open Case Management Workspace &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
