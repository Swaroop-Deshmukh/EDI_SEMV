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
  Loader2,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { useTenders } from '@/api/hooks';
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

export default function HomePage() {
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
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      {/* Top Institutional Utility Bar */}
      <div className="border-b border-slate-200 bg-[#F1F4F8] text-[11px] text-slate-600">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between px-5 md:px-8">
          <span className="font-medium text-slate-700">Public Procurement | Academic Initiative</span>
          <span className="font-semibold text-amber-800">Academic Prototype</span>
        </div>
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-40 border-b-[3px] border-[#E67E22] bg-[#0B2D5C] text-white shadow-xs">
        <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8" aria-label="Main">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded bg-white/10">
              <ShieldCheck className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">AI Public Procurement Auditor</div>
              <div className="text-[10px] uppercase tracking-wider text-amber-200">सार्वजनिक खरीद लेखा परीक्षा · Academic Prototype</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <a href="#registry" className="hidden text-xs text-white/90 hover:text-white sm:inline">Public Registry</a>
            <Link href={workspaceHref} className="rounded bg-[#E67E22] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#cf6d17]">
              {isAuthenticated ? 'Open Dashboard' : 'Auditor Sign In'}
            </Link>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-12 md:px-8 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded border border-[#D3E2F4] bg-[#EDF4FC] px-2.5 py-1 text-[11px] font-semibold text-[#0B2D5C]">
              Assam Public Procurement Monitoring · Academic Prototype
            </span>
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-[#0B2D5C] sm:text-4xl">
              Transparent procurement. Informed audit decisions.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-700">
              An explainable risk-screening console for public procurement notices. It scores tenders across statistical and procedural indicators, inspects vendor relationships, and verifies invoice documents.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={workspaceHref} className="btn btn-primary h-10 px-5">
                {isAuthenticated ? 'Enter Dashboard' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href="#registry" className="btn bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 h-10 px-5">
                <Search className="h-4 w-4" aria-hidden="true" />
                Browse Public Tenders
              </a>
            </div>
            <p className="max-w-lg text-[11px] text-slate-500">
              Disclaimer: Automated risk scores are screening indicators to prioritize audit review. They are not findings of fraud or wrongdoing.
            </p>
          </div>
          <div className="rounded-lg border border-[#DCE3EC] bg-white p-5 shadow-xs space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">System Scope</div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Assam Tender Notices</div>
                <div className="text-lg font-bold text-[#0B2D5C]">34,232</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Procuring Departments</div>
                <div className="text-lg font-bold text-[#0B2D5C]">101</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">World Bank India Vendors</div>
                <div className="text-lg font-bold text-[#0B2D5C]">9,529</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">Contract Awards Indexed</div>
                <div className="text-lg font-bold text-[#0B2D5C]">24,067</div>
              </div>
            </div>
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
                        <td>{t.risk_band ? <RiskBadge level={t.risk_band} score={t.risk_score} size="sm" /> : <span className="text-3xs text-ink-3">Not scored</span>}</td>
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

      <footer className="bg-[#0B2D5C] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-6 text-xs text-slate-200 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            <span>AI Public Procurement Auditor · Academic Prototype (GeM / CPPP Style)</span>
          </div>
          <div className="flex gap-5">
            <a href="#capabilities" className="hover:text-white">Capabilities</a>
            <a href="#registry" className="hover:text-white">Public Registry</a>
            <Link href="/login" className="hover:text-white">Auditor Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
