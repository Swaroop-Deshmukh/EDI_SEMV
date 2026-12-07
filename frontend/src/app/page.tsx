'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  ArrowRight,
  Search,
  Radar,
  Brain,
  Network,
  ScrollText,
  Database,
  Gauge,
  FileSearch,
  Gavel,
  Moon,
  Sun,
  Loader2,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { useTenders } from '@/api/hooks';
import { useTheme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { RiskBadge } from '@/components/common/RiskBadge';
import { formatInrCrore } from '@/utils/format';

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Radar, title: 'Anomaly detection', body: 'Isolation-forest and rule indicators flag single bidders, short windows, price outliers and split purchases.' },
  { icon: Brain, title: 'Explainable scoring', body: 'Every 0–100 score breaks down into the red flags behind it, so an auditor can check the reasoning.' },
  { icon: Network, title: 'Relationship network', body: 'Contract awards are linked into a vendor–project graph that exposes repeat winners and clusters.' },
  { icon: ScrollText, title: 'Evidence-grade trail', body: 'Cases, notes and escalations are written to a hash-chained audit log that shows any tampering.' },
];

const PIPELINE: { icon: LucideIcon; step: string; title: string; body: string }[] = [
  { icon: Database, step: '01', title: 'Ingest', body: 'Assam OCDS tender notices and World Bank contract awards, normalised and de-duplicated.' },
  { icon: Gauge, step: '02', title: 'Score', body: 'Calibrated risk bands: Low, Medium, High and Critical.' },
  { icon: FileSearch, step: '03', title: 'Explain', body: 'Ranked red flags with plain-language reasons for each notice.' },
  { icon: Gavel, step: '04', title: 'Investigate', body: 'Open a dossier, attach evidence, escalate with a second reviewer.' },
];

const CATEGORIES = [
  { value: 'All', label: 'All categories' },
  { value: 'Works', label: 'Works' },
  { value: 'Goods', label: 'Goods' },
  { value: 'Services', label: 'Services' },
];

/** Decorative product preview. It shows the interface shape only, not data. */
function ConsolePreview() {
  const rows = [
    { w: '78%', band: 'CRITICAL' as const },
    { w: '64%', band: 'HIGH' as const },
    { w: '71%', band: 'HIGH' as const },
    { w: '55%', band: 'MEDIUM' as const },
    { w: '68%', band: 'LOW' as const },
  ];
  const tone = { CRITICAL: 'bg-risk-critical', HIGH: 'bg-risk-high', MEDIUM: 'bg-risk-medium', LOW: 'bg-risk-low' };
  return (
    <div aria-hidden="true" className="panel-glow relative overflow-hidden p-4 shadow-panel">
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-risk-critical/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-risk-medium/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-risk-low/70" />
        <span className="ml-3 h-5 flex-1 rounded-md bg-surface-2 ring-1 ring-line" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg bg-surface-2/70 p-2.5 ring-1 ring-line">
            <div className="h-1.5 w-10 rounded bg-ink-3/30" />
            <div className="mt-2 h-4 w-14 rounded bg-ink/20" />
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-20 items-end gap-1.5 rounded-lg bg-surface-2/50 p-2.5 ring-1 ring-line">
        {[38, 52, 44, 70, 62, 86, 74, 92].map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[3px] bg-series-1/80" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2 rounded-md bg-surface-2/40 px-2 py-1.5 ring-1 ring-line/70">
            <span className={`h-2 w-2 rounded-full ${tone[r.band]}`} />
            <span className="h-1.5 rounded bg-ink-3/30" style={{ width: r.w }} />
            <span className={`ml-auto h-3 w-9 rounded ${tone[r.band]} opacity-30`} />
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scan bg-gradient-to-b from-accent/0 via-accent/10 to-accent/0" />
    </div>
  );
}

export default function HomePage() {
  const { theme, toggle } = useTheme();
  const { isAuthenticated } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('All');

  const { data, isLoading, isError } = useTenders({
    search: searchQuery.trim() || undefined,
    category: category === 'All' ? undefined : category,
    page_size: 8,
  });
  const tenders = data?.items ?? [];
  const workspaceHref = isAuthenticated ? '/overview' : '/login';

  return (
    <div className="relative min-h-screen overflow-x-hidden text-ink">
      {/* Ambient backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px]">
        <div className="grid-backdrop absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_70%)]" />
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-accent/10 blur-[140px]" />
        <div className="absolute right-0 top-64 h-80 w-80 rounded-full bg-accent-2/10 blur-[120px]" />
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/70 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8" aria-label="Main">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-2 shadow-glow">
              <ShieldCheck className="h-4 w-4 text-canvas" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-semibold tracking-tight">
              Procurement<span className="text-accent">Auditor</span>
            </span>
          </Link>
          <div className="hidden items-center gap-7 text-xs font-medium text-ink-3 md:flex">
            <a href="#capabilities" className="transition-colors hover:text-ink">Capabilities</a>
            <a href="#how" className="transition-colors hover:text-ink">How it works</a>
            <a href="#registry" className="transition-colors hover:text-ink">Public registry</a>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-3 transition-colors hover:text-ink"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link href={workspaceHref} className="btn btn-primary">
              {isAuthenticated ? 'Open workspace' : 'Sign in'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-16 md:px-8 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
          <div className="animate-fade-up">
            <span className="chip text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              Integrity intelligence for Assam public procurement
            </span>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Find the tenders that
              <br />
              <span className="text-gradient">deserve a second look.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-2">
              An audit console that scores every procurement notice for risk, explains each red flag in plain language, maps repeat winners across projects, and keeps an evidence-grade case trail.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={workspaceHref} className="btn btn-primary h-11 px-5">
                Enter auditor workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href="#registry" className="btn btn-ghost h-11 px-5">
                <Search className="h-4 w-4" aria-hidden="true" />
                Browse public tenders
              </a>
            </div>
            <p className="mt-6 max-w-lg text-2xs text-ink-3">
              Risk scores are investigative leads that support auditor judgement. They are not legal findings of wrongdoing.
            </p>
          </div>
          <div className="relative animate-fade-up [animation-delay:120ms]">
            <ConsolePreview />
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 md:px-8">
          <div className="max-w-2xl">
            <div className="eyebrow text-accent">Capabilities</div>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">Built for the audit desk, not the boardroom.</h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <article key={title} className="panel group p-5 transition-all hover:-translate-y-0.5 hover:shadow-glow">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent ring-1 ring-accent/20 transition-colors group-hover:bg-accent group-hover:text-canvas">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-sm font-semibold">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Pipeline */}
        <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 md:px-8">
          <div className="max-w-2xl">
            <div className="eyebrow text-accent">How it works</div>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">From raw notice to case file in four steps.</h2>
          </div>
          <ol className="relative mt-10 grid gap-4 md:grid-cols-4">
            <span aria-hidden="true" className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent md:block" />
            {PIPELINE.map(({ icon: Icon, step, title, body }) => (
              <li key={step} className="relative">
                <span className="relative grid h-12 w-12 place-items-center rounded-2xl border border-accent/30 bg-surface text-accent shadow-glow">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="mt-4 font-mono text-3xs text-ink-3">STEP {step}</div>
                <h3 className="mt-1 text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-3">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Public registry */}
        <section id="registry" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 md:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="eyebrow text-accent">Public registry</div>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">Published tender notices</h2>
              <p className="mt-1 text-xs text-ink-3">Live records from the Assam OCDS dataset.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reference, title, buyer…"
                  aria-label="Search public tenders"
                  className="field h-10 w-64 pl-9"
                />
              </div>
              <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Category">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategory(c.value)}
                    aria-pressed={category === c.value}
                    className={`rounded-md px-3 py-1.5 text-2xs font-medium transition-colors ${category === c.value ? 'bg-accent/15 text-accent' : 'text-ink-3 hover:text-ink'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="panel mt-6 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="gov-table w-full text-left">
                <thead>
                  <tr>
                    <th>Notice</th>
                    <th>Procuring department</th>
                    <th>Published</th>
                    <th className="text-right">Estimated value</th>
                    <th>Screening</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-xs text-ink-3">
                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-accent" aria-hidden="true" />
                        Loading notices…
                      </td>
                    </tr>
                  ) : isError ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-xs text-ink-3">The registry is unavailable right now. Check that the API is running.</td>
                    </tr>
                  ) : tenders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-xs text-ink-3">No notices match this search.</td>
                    </tr>
                  ) : (
                    tenders.map((t) => (
                      <tr key={t.tender_id} className="group">
                        <td className="max-w-md">
                          <Link href={`/procurement/contracts/${t.tender_id}`} className="line-clamp-1 font-medium text-ink group-hover:text-accent">
                            {t.title}
                          </Link>
                          <div className="mt-0.5 font-mono text-3xs text-ink-3">{t.ocid}</div>
                        </td>
                        <td>
                          <div className="max-w-xs truncate text-xs text-ink-2">{t.buyer_name || 'Procuring authority'}</div>
                          <div className="text-3xs text-ink-3">{t.category || '—'}</div>
                        </td>
                        <td className="whitespace-nowrap font-mono text-2xs text-ink-3">{t.date_published ? t.date_published.slice(0, 10) : '—'}</td>
                        <td className="whitespace-nowrap text-right font-mono text-xs tabular-nums">{formatInrCrore(t.estimated_value, 2)}</td>
                        <td>{t.risk_band ? <RiskBadge level={t.risk_band} score={Math.round(t.risk_score ?? 0)} size="sm" /> : <span className="text-3xs text-ink-3">Not scored</span>}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-2xs text-ink-3">
              <span>
                Showing {tenders.length} of {data?.total?.toLocaleString('en-IN') ?? '—'} notices
              </span>
              <Link href={workspaceHref} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                Full search in the workspace <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-2xs text-ink-3 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            AI Public Procurement Auditor: an audit-support tool for Assam public procurement data.
          </div>
          <div className="flex gap-5">
            <a href="#capabilities" className="hover:text-ink">Capabilities</a>
            <a href="#registry" className="hover:text-ink">Registry</a>
            <Link href="/login" className="hover:text-ink">Auditor sign-in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
