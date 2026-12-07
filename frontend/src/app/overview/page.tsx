'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  FileSpreadsheet,
  Briefcase,
  ArrowRight,
  IndianRupee,
  Gauge,
  PlusCircle,
  Search,
  Radar,
  Activity,
  type LucideIcon,
} from 'lucide-react';
import { useStatsOverview, useTenders } from '@/api/hooks';
import { useCases } from '@/context/CaseContext';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/i18n/LanguageContext';
import { RiskBadge } from '@/components/common/RiskBadge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ChartFrame, ColumnChart, LineChart } from '@/components/charts/Charts';
import { RiskLadder } from '@/components/charts/RiskLadder';
import { formatInrCrore } from '@/utils/format';

const nf = (n: number) => n.toLocaleString('en-IN');
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  tone = 'default',
  loading,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  href: string;
  tone?: 'default' | 'alert';
  loading: boolean;
}) {
  const alert = tone === 'alert';
  return (
    <Link
      href={href}
      className={`group panel relative overflow-hidden p-4 transition-all hover:-translate-y-0.5 hover:shadow-glow ${alert ? 'ring-1 ring-risk-high/30' : ''}`}
    >
      {alert && <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-risk-high to-transparent" aria-hidden="true" />}
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        <span className={`grid h-7 w-7 place-items-center rounded-lg ${alert ? 'bg-risk-high/15 text-risk-high' : 'bg-accent/10 text-accent'}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-8 w-32" />
      ) : (
        <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">{value}</div>
      )}
      <div className="mt-3 flex items-center justify-between text-2xs text-ink-3">
        <span className="truncate">{hint}</span>
        <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:text-accent group-hover:opacity-100" aria-hidden="true" />
      </div>
    </Link>
  );
}

function PanelHeader({ icon: Icon, title, subtitle, href, linkLabel }: { icon: LucideIcon; title: string; subtitle: string; href: string; linkLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <p className="text-2xs text-ink-3">{subtitle}</p>
        </div>
      </div>
      <Link href={href} className="inline-flex items-center gap-1 text-2xs font-semibold text-accent hover:underline">
        {linkLabel}
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function OverviewPage() {
  const { currentUser, activeRole } = useAuth();
  const { t } = useTranslation();
  const { data: stats, isLoading: statsLoading, isError: statsError } = useStatsOverview();
  const { cases } = useCases();
  const { data: elevated, isLoading: tendersLoading } = useTenders({
    risk_band: 'High',
    page_size: 6,
    sort_by: 'risk_score',
    sort_order: 'desc',
  });

  const kpis = stats?.kpis;
  const totalVolume = kpis?.total_volume_inr ?? kpis?.total_estimated_value ?? 0;
  const elevatedCount = (kpis?.high_risk_count ?? 0) + (kpis?.critical_risk_count ?? 0);
  const trends = (stats?.trends ?? []).map((tr, i) => ({
    label: (tr.period || tr.month || `P${i + 1}`).replace(/^20(\d\d)-20(\d\d)$/, '$1–$2'),
    count: tr.tender_count || 0,
    risk: tr.mean_risk_score ?? tr.avg_risk_score ?? 0,
  }));
  const firstName = currentUser.name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s+/, '').split(' ')[0];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="panel-glow relative overflow-hidden p-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="eyebrow">Executive Audit Dashboard</h1>
              <span className={`chip ${statsError ? 'text-risk-critical' : 'text-risk-low'}`}>
                <span className="relative flex h-1.5 w-1.5">
                  <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${statsError ? 'bg-risk-critical' : 'bg-risk-low'}`} />
                  <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${statsError ? 'bg-risk-critical' : 'bg-risk-low'}`} />
                </span>
                {statsError ? 'API unreachable' : t.systemReady}
              </span>
            </div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Good to see you, <span className="text-gradient">{firstName}</span>
            </h2>
            <p className="max-w-2xl text-sm text-ink-2">
              Signed in as <span className="font-medium text-ink">{activeRole}</span>.{' '}
              {kpis ? (
                <>
                  Monitoring <strong className="font-semibold text-ink">{nf(kpis.total_tenders)}</strong> Assam procurement notices worth{' '}
                  <strong className="font-semibold text-ink">{formatInrCrore(totalVolume, 0)}</strong>.{' '}
                  <strong className="font-semibold text-risk-high">{nf(elevatedCount)}</strong> need priority review.
                </>
              ) : (
                'Loading the procurement picture…'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/investigations/queue?risk_band=High" className="btn btn-primary">
              <Radar className="h-4 w-4" aria-hidden="true" />
              Review elevated queue
            </Link>
            <Link href="/investigations/create-case" className="btn btn-ghost">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              {t.createCase}
            </Link>
            <Link href="/procurement/contracts" className="btn btn-ghost">
              <Search className="h-4 w-4" aria-hidden="true" />
              {t.navTenders}
            </Link>
          </div>
        </div>
      </section>

      {/* KPI tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={t.totalTenders}
          value={kpis ? nf(kpis.total_tenders) : '—'}
          hint="Assam state public procurement"
          icon={FileSpreadsheet}
          href="/investigations/queue"
          loading={statsLoading}
        />
        <StatTile
          label={t.totalVolume}
          value={kpis ? formatInrCrore(totalVolume, 0) : '—'}
          hint="Estimated value, all fiscal years"
          icon={IndianRupee}
          href="/investigations/queue?sort_by=estimated_value&sort_order=desc"
          loading={statsLoading}
        />
        <StatTile
          label={t.elevatedRiskNotices}
          value={kpis ? nf(elevatedCount) : '—'}
          hint={kpis ? `${nf(kpis.critical_risk_count)} critical · ${nf(kpis.high_risk_count)} high` : 'High and critical bands'}
          icon={ShieldAlert}
          href="/investigations/queue?risk_band=High"
          tone="alert"
          loading={statsLoading}
        />
        <StatTile
          label={t.averageRiskScore}
          value={kpis ? `${kpis.avg_risk_score.toFixed(1)}` : '—'}
          hint={kpis ? `out of 100 · ${nf(kpis.flagged_tenders_count)} notices carry a red flag` : 'Calibrated 0–100 score'}
          icon={Gauge}
          href="/investigations/queue?sort_by=risk_score&sort_order=desc"
          loading={statsLoading}
        />
      </div>

      {/* Risk ladder + trends */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className="panel p-5 xl:col-span-4" aria-label={t.riskDistribution}>
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-ink">{t.riskDistribution}</h3>
            <p className="mt-0.5 text-2xs text-ink-3">Select a band to open it in the queue</p>
          </div>
          {statsLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-9 w-full" />
              ))}
            </div>
          ) : (
            <RiskLadder rows={stats?.risk_distribution ?? []} />
          )}
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-8">
          <ChartFrame
            title="Notices per fiscal year"
            subtitle="Tender notices published, by fiscal year (FY)"
            data={trends.map((d) => ({ label: d.label, value: d.count }))}
            format={(v) => `${nf(v)} notices`}
            valueLabel="Notices"
          >
            {statsLoading ? (
              <div className="skeleton h-[220px] w-full" />
            ) : (
              <ColumnChart
                data={trends.map((d) => ({ label: d.label, value: d.count }))}
                format={(v) => `${nf(v)} notices`}
                axisFormat={compact}
                ariaLabel="Column chart of tender notices per fiscal year"
              />
            )}
          </ChartFrame>
          <ChartFrame
            title="Mean risk score per fiscal year"
            subtitle="Average calibrated score, 0–100"
            data={trends.map((d) => ({ label: d.label, value: d.risk }))}
            format={(v) => `${v.toFixed(1)} / 100`}
            valueLabel="Mean risk"
          >
            {statsLoading ? (
              <div className="skeleton h-[220px] w-full" />
            ) : (
              <LineChart
                data={trends.map((d) => ({ label: d.label, value: d.risk }))}
                format={(v) => `${v.toFixed(1)} / 100`}
                axisFormat={(v) => String(v)}
                ariaLabel="Line chart of mean risk score per fiscal year"
              />
            )}
          </ChartFrame>
        </div>
      </div>

      {/* Queue + cases */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="panel flex flex-col overflow-hidden">
          <PanelHeader icon={Activity} title="Prioritized anomaly queue" subtitle="Highest-scoring High-band notices" href="/investigations/queue" linkLabel="Full queue" />
          <div className="flex-1 divide-y divide-line">
            {tendersLoading ? (
              [0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2 px-5 py-3.5">
                  <div className="skeleton h-3 w-40" />
                  <div className="skeleton h-4 w-full" />
                </div>
              ))
            ) : (elevated?.items ?? []).length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-ink-3">No elevated-risk notices found.</p>
            ) : (
              (elevated?.items ?? []).map((item, i) => (
                <div key={item.tender_id} data-testid={`overview-tender-${item.ocid}`} className="group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-2/60">
                  <span className="w-5 font-mono text-2xs text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-mono text-3xs text-ink-3">
                      <span className="truncate">{item.ocid}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.buyer_name || 'Procuring authority'}</span>
                    </div>
                    <Link href={`/procurement/contracts/${item.tender_id}`} className="mt-0.5 block truncate text-[13px] font-medium text-ink group-hover:text-accent">
                      {item.title}
                    </Link>
                  </div>
                  <span className="hidden font-mono text-xs tabular-nums text-ink-2 sm:block">{formatInrCrore(item.estimated_value, 2)}</span>
                  <RiskBadge score={Math.round(item.risk_score || 0)} level={item.risk_band || 'HIGH'} size="sm" />
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel flex flex-col overflow-hidden">
          <PanelHeader icon={Briefcase} title="Active investigation dossiers" subtitle="Cases stored in the audit database" href="/investigations/cases" linkLabel={`All (${cases.length})`} />
          <div className="flex-1 divide-y divide-line">
            {cases.length === 0 ? (
              <div className="space-y-3 px-5 py-10 text-center">
                <Briefcase className="mx-auto h-7 w-7 text-ink-3" aria-hidden="true" />
                <p className="text-xs text-ink-3">No investigations opened yet.</p>
                <Link href="/investigations/create-case" className="btn btn-ghost">
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Open the first dossier
                </Link>
              </div>
            ) : (
              cases.slice(0, 6).map((cs) => (
                <div key={cs.id} className="group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-2/60">
                  <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-3xs font-semibold text-ink-2 ring-1 ring-line">{cs.caseNumber}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/investigations/${cs.id}`} className="block truncate text-[13px] font-medium text-ink group-hover:text-accent">
                      {cs.title}
                    </Link>
                    <div className="truncate text-3xs text-ink-3">
                      {cs.assignedAuditorName} · {cs.evidenceItems.length} evidence item{cs.evidenceItems.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <StatusBadge status={cs.status} size="sm" />
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
