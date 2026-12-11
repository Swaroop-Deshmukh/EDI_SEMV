'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  FileSpreadsheet,
  ArrowRight,
  IndianRupee,
  Gauge,
  FileSearch,
  ChevronDown,
  ChevronRight,
  SearchCode,
  Network,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { useModelDiagnostics, useStatsOverview, useTenders } from '@/api/hooks';
import { RiskBadge } from '@/components/common/RiskBadge';
import { ChartFrame, ColumnChart, LineChart } from '@/components/charts/Charts';
import { formatInrCrore } from '@/utils/format';

const nf = (n: number) => n.toLocaleString('en-IN');
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

const BAND_COLORS: Record<string, string> = {
  Critical: '#B91C1C',
  High: '#D97706',
  Medium: '#EAB308',
  Low: '#15803D',
};

function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  accentValue = false,
  loading,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  href: string;
  accentValue?: boolean;
  loading: boolean;
}) {
  return (
    <Link
      href={href}
      className="group rounded-lg border border-[#DCE3EC] bg-white p-4 shadow-2xs transition-colors hover:border-[#0B2D5C]/50"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        <span className={`grid h-7 w-7 place-items-center rounded border ${accentValue ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-[#0B2D5C]'}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-7 w-28" />
      ) : (
        <div className={`mt-2 text-2xl font-bold tabular-nums ${accentValue ? 'text-[#B45309]' : 'text-[#0B2D5C]'}`}>
          {value}
        </div>
      )}
      <div className="mt-1.5 text-[11px] text-slate-500 truncate">{hint}</div>
    </Link>
  );
}

function RiskDonut({ rows }: { rows: Array<{ band: string; count: number; percentage: number }> }) {
  const ordered = ['Critical', 'High', 'Medium', 'Low'].map(
    (b) => rows.find((r) => r.band.toLowerCase() === b.toLowerCase()) || { band: b, count: 0, percentage: 0 }
  );
  const total = ordered.reduce((acc, r) => acc + r.count, 0);
  const lowPct = ordered.find((r) => r.band === 'Low')?.percentage ?? 0;

  const r = 44;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-6">
      <div className="relative h-32 w-32 shrink-0 mx-auto sm:mx-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" role="img" aria-label="Risk band distribution donut">
          <circle cx="60" cy="60" r={r} fill="none" stroke="#E2E8F0" strokeWidth="14" />
          {total > 0 &&
            ordered.map((item) => {
              const frac = item.count / total;
              const dash = Math.max(frac * c, item.count > 0 ? 2 : 0);
              const seg = (
                <circle
                  key={item.band}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={BAND_COLORS[item.band]}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${c}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return seg;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-bold text-[#0B2D5C] tabular-nums">{lowPct.toFixed(2)}%</span>
          <span className="text-[10px] text-slate-500">Low risk</span>
        </div>
      </div>

      <div className="flex-1 divide-y divide-slate-100 text-xs">
        {ordered.map((item) => (
          <Link
            key={item.band}
            href={`/procurement/contracts?risk_band=${item.band}`}
            className="flex items-center justify-between py-2 hover:bg-slate-50 px-1.5 rounded"
          >
            <span className="flex items-center gap-2 font-medium text-slate-800">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: BAND_COLORS[item.band] }} />
              {item.band}
            </span>
            <span className="flex items-center gap-4 font-mono tabular-nums">
              <strong className="text-slate-900">{nf(item.count)}</strong>
              <span className="w-14 text-right text-slate-500">
                {item.percentage < 0.01 && item.count > 0 ? `${item.percentage.toFixed(3)}%` : `${item.percentage.toFixed(2)}%`}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data: stats, isLoading: statsLoading, isError: statsError } = useStatsOverview();
  const { data: flagged, isLoading: tendersLoading } = useTenders({
    page_size: 6,
    sort_by: 'risk_score',
    sort_order: 'desc',
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const { data: diagnostics, isLoading: diagLoading } = useModelDiagnostics();

  const kpis = stats?.kpis;
  const totalVolume = kpis?.total_estimated_value ?? kpis?.total_volume_inr;
  const elevatedCount = kpis ? kpis.high_risk_count + kpis.critical_risk_count : undefined;
  const trends = (stats?.trends ?? []).map((tr, i) => ({
    label: (tr.period || tr.month || `P${i + 1}`).replace(/^20(\d\d)-20(\d\d)$/, '$1–$2'),
    count: tr.tender_count || 0,
    risk: tr.mean_risk_score ?? tr.avg_risk_score ?? 0,
  }));

  return (
    <div className="space-y-5">
      {/* Light Blue Hero Banner */}
      <section className="rounded-lg border border-[#D3E2F4] bg-[#EDF4FC] p-5 md:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B2D5C]">
              Procurement Monitoring System · Academic Prototype
            </div>
            <h1 className="text-xl font-bold text-[#0B2D5C] sm:text-2xl">
              Transparent procurement. Informed decisions.
            </h1>
            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              Identify procurement irregularities and prioritize public expenditure for audit review using explainable machine learning and forensic rules.
            </p>
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <span className={`h-2 w-2 rounded-full ${statsError ? 'bg-red-600' : 'bg-emerald-600'}`} />
              <span>{statsError ? 'Audit API unreachable' : 'Analysis system operational'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link href="/procurement/contracts?risk_band=High" className="btn btn-primary">
                Review flagged tenders
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/evidence/documents" className="btn bg-white border border-slate-300 text-slate-800 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                Analyse document
              </Link>
            </div>
          </div>

          <div className="hidden md:flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white border border-[#D3E2F4] text-[#0B2D5C]">
            <FileSearch className="h-11 w-11" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Procurement notices"
          value={kpis ? nf(kpis.total_tenders) : '—'}
          hint="Assam OCDS procuring authorities"
          icon={FileSpreadsheet}
          href="/procurement/contracts"
          loading={statsLoading}
        />
        <StatTile
          label="Estimated tender value"
          value={kpis ? formatInrCrore(totalVolume, 0) : '—'}
          hint="Historical tender estimates (not payments)"
          icon={IndianRupee}
          href="/procurement/contracts?sort_by=estimated_value"
          loading={statsLoading}
        />
        <StatTile
          label="Priority review"
          value={elevatedCount !== undefined ? nf(elevatedCount) : '—'}
          hint={kpis ? `${nf(kpis.critical_risk_count)} Critical · ${nf(kpis.high_risk_count)} High` : 'High & Critical bands'}
          icon={ShieldAlert}
          href="/procurement/contracts?risk_band=High"
          accentValue
          loading={statsLoading}
        />
        <StatTile
          label="Average risk score"
          value={kpis ? `${kpis.avg_risk_score.toFixed(1)} / 100` : '—'}
          hint="Across all scored tender notices"
          icon={Gauge}
          href="/procurement/contracts"
          loading={statsLoading}
        />
      </div>

      {/* Procurement Risk Overview + Yearly Trends */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="rounded-lg border border-[#DCE3EC] bg-white p-5 shadow-2xs xl:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#0B2D5C]">Procurement Risk Overview</h2>
            <p className="text-[11px] text-slate-500 mb-4">Distribution across risk bands (click a row to filter records)</p>
            {statsLoading ? (
              <div className="skeleton h-32 w-full" />
            ) : (
              <RiskDonut rows={stats?.risk_distribution ?? []} />
            )}
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            Risk scores are screening indicators, not findings of fraud.
          </p>
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-7">
          <ChartFrame
            title="Yearly Notice Volume"
            subtitle="Tender notices by fiscal year"
            data={trends.map((d) => ({ label: d.label, value: d.count }))}
            format={(v) => `${nf(v)} notices`}
            valueLabel="Notices"
          >
            {statsLoading ? (
              <div className="skeleton h-[200px] w-full" />
            ) : (
              <ColumnChart
                data={trends.map((d) => ({ label: d.label, value: d.count }))}
                format={(v) => `${nf(v)} notices`}
                axisFormat={compact}
                ariaLabel="Column chart of tender notices by fiscal year"
              />
            )}
          </ChartFrame>

          <ChartFrame
            title="Yearly Mean Risk Score"
            subtitle="Average 0–100 score by fiscal year"
            data={trends.map((d) => ({ label: d.label, value: d.risk }))}
            format={(v) => `${v.toFixed(1)} / 100`}
            valueLabel="Mean risk"
          >
            {statsLoading ? (
              <div className="skeleton h-[200px] w-full" />
            ) : (
              <LineChart
                data={trends.map((d) => ({ label: d.label, value: d.risk }))}
                format={(v) => `${v.toFixed(1)} / 100`}
                axisFormat={(v) => String(v)}
                ariaLabel="Line chart of mean risk score by fiscal year"
              />
            )}
          </ChartFrame>
        </div>
      </div>

      {/* Tenders Requiring Attention */}
      <section className="rounded-lg border border-[#DCE3EC] bg-white shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#0B2D5C]">Tenders Requiring Attention</h2>
            <p className="text-[11px] text-slate-500">Prioritized by AI risk score (Critical &amp; High bands)</p>
          </div>
          <Link href="/procurement/contracts" className="text-xs font-semibold text-[#0B2D5C] hover:underline">
            View all &rarr;
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left gov-table">
            <thead>
              <tr>
                <th>Tender / Department</th>
                <th className="text-right">Estimated Value</th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tendersLoading ? (
                <tr>
                  <td colSpan={3} className="p-8 text-center text-xs text-slate-500">Loading flagged tenders...</td>
                </tr>
              ) : (flagged?.items ?? []).length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-8 text-center text-xs text-slate-500">No scored tenders found.</td>
                </tr>
              ) : (
                (flagged?.items ?? []).map((item) => (
                  <tr key={item.tender_id} className="hover:bg-slate-50">
                    <td>
                      <Link href={`/procurement/contracts/${item.tender_id}`} className="text-xs font-semibold text-[#0B2D5C] hover:underline line-clamp-1">
                        {item.title}
                      </Link>
                      <div className="text-[11px] text-slate-500">{item.buyer_name || 'Not Recorded'} · <span className="font-mono">{item.ocid}</span></div>
                    </td>
                    <td className="text-right font-mono text-xs text-slate-800 whitespace-nowrap">
                      {formatInrCrore(item.estimated_value, 2)}
                    </td>
                    <td className="whitespace-nowrap">
                      {item.risk_score !== null && item.risk_score !== undefined ? (
                        <RiskBadge score={item.risk_score} level={item.risk_band || 'LOW'} size="sm" />
                      ) : (
                        <span className="text-[11px] text-slate-400">Not Scored</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quick Access */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#0B2D5C]">Quick Access</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { href: '/risk-analysis', title: 'Risk Analysis', desc: 'Understand flagged tenders & eight risk checks', icon: SearchCode },
            { href: '/entities/vendors', title: 'Vendor Analysis', desc: 'Explore supplier awards & relationship graph', icon: Network },
            { href: '/evidence/documents', title: 'Document Analysis', desc: 'Upload and verify PDF/image/CSV invoices', icon: FileSearch },
          ].map(({ href, title, desc, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-lg border border-[#DCE3EC] bg-white p-4 shadow-2xs transition-colors hover:border-[#0B2D5C]"
            >
              <span className="grid h-8 w-8 place-items-center rounded border border-slate-200 bg-slate-50 text-[#0B2D5C] mb-3">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="text-sm font-semibold text-[#0B2D5C] group-hover:underline">{title}</div>
              <p className="mt-1 text-xs text-slate-600">{desc}</p>
              <ArrowRight className="mt-2 h-3.5 w-3.5 text-[#0B2D5C]" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Collapsed Advanced Analysis */}
      <section className="rounded-lg border border-[#DCE3EC] bg-white shadow-2xs">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-slate-50"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            {showAdvanced ? <ChevronDown className="h-4 w-4 text-[#0B2D5C]" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
            <span>Advanced Analysis: Model Diagnostics &amp; Coverage</span>
          </div>
          <span className="text-[11px] text-slate-500">{showAdvanced ? 'Collapse' : 'Expand'}</span>
        </button>

        {showAdvanced && (
          <div className="border-t border-slate-200 p-4 space-y-3 text-xs">
            {diagLoading || !diagnostics ? (
              <p className="text-slate-500">Loading model diagnostics...</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700 mb-1">Model Configuration</div>
                  <div>Type: {diagnostics.model.model_type} + Rule Engine</div>
                  <div>Features: {diagnostics.model.model_feature_count} model / {diagnostics.model.engineered_feature_count} engineered</div>
                  <div>Training rows: {diagnostics.model.training_rows?.toLocaleString('en-IN') ?? '—'}</div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700 mb-1">Supervised Evaluation</div>
                  <div className="text-amber-800 font-semibold">
                    {diagnostics.evaluation.supervised_metrics_status === 'computable' ? 'Ready' : 'Not Computable Yet'}
                  </div>
                  <div className="text-slate-600 mt-0.5">{diagnostics.evaluation.reason}</div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-700 mb-1">Database Coverage</div>
                  <div>Vendors (India): {nf(diagnostics.data_coverage.vendors)}</div>
                  <div>Awards (India): {nf(diagnostics.data_coverage.awards)} ({nf(diagnostics.data_coverage.linked_awards)} linked)</div>
                  <div>Co-bid rosters: {nf(diagnostics.data_coverage.bids)}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
