'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShieldAlert,
  Briefcase,
  PlusCircle,
  FileSpreadsheet,
  FileText,
  Gavel,
  Building2,
  Landmark,
  Share2,
  FileBarChart,
  History,
  Users,
  Search,
  ChevronDown,
  AlertTriangle,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStatsOverview } from '@/api/hooks';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate?: () => void }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
        active ? 'bg-accent/10 text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
      }`}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent shadow-[0_0_12px_rgb(var(--accent))]"
        />
      )}
      <Icon
        className={`h-4 w-4 shrink-0 transition-colors ${active ? 'text-accent' : 'text-ink-3 group-hover:text-ink-2'}`}
        aria-hidden="true"
      />
      <span className="truncate">{item.label}</span>
      {item.badge && (
        <span className="ml-auto rounded-md bg-risk-high/15 px-1.5 py-0.5 font-mono text-3xs font-bold text-risk-high ring-1 ring-risk-high/30">
          {item.badge}
        </span>
      )}
    </Link>
  );
}

export const Sidebar: React.FC<{ onNavigate?: () => void; onClose?: () => void }> = ({ onNavigate, onClose }) => {
  const pathname = usePathname();
  const { activeRole } = useAuth();
  const { data: stats, isSuccess: apiOnline, isError: apiDown } = useStatsOverview();
  const [isNeedsAwardOpen, setIsNeedsAwardOpen] = useState(false);

  const elevated = stats ? stats.kpis.high_risk_count + stats.kpis.critical_risk_count : undefined;

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: 'Detect',
      items: [
        { label: 'Overview', href: '/overview', icon: LayoutDashboard },
        {
          label: 'Prioritized Queue',
          href: '/investigations/queue',
          icon: ShieldAlert,
          badge: elevated !== undefined ? elevated.toLocaleString('en-IN') : undefined,
        },
      ],
    },
    {
      label: 'Investigate',
      items: [
        { label: 'My Cases', href: '/investigations/cases', icon: Briefcase },
        { label: 'Create Investigation', href: '/investigations/create-case', icon: PlusCircle },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        { label: 'Vendor Registry', href: '/entities/vendors', icon: Building2 },
        { label: 'Relationship Network', href: '/network', icon: Share2 },
        { label: 'Buyer Departments', href: '/entities/buyers', icon: Landmark },
        { label: 'Tender Search', href: '/procurement/contracts', icon: Search },
      ],
    },
    {
      label: 'Governance',
      items: [
        { label: 'System Audit Log', href: '/security/audit-log', icon: History },
        { label: 'Case Reports', href: '/reports/case-reports', icon: FileBarChart },
        { label: 'Exported Dossiers', href: '/reports/exported', icon: FileText },
        { label: 'Security Center', href: '/security/center', icon: ShieldCheck },
        ...(activeRole === 'Administrator' ? [{ label: 'Users & Roles', href: '/security/users', icon: Users }] : []),
      ],
    },
  ];

  const needsAwardItems: NavItem[] = [
    { label: 'Missing Data Guide', href: '/needs-award-data', icon: AlertTriangle },
    { label: 'Bids & Tenderers', href: '/procurement/bids', icon: Gavel },
    { label: 'Payment Transactions', href: '/procurement/transactions', icon: FileSpreadsheet },
  ];
  const needsAwardActive = needsAwardItems.some((i) => isActive(pathname, i.href));

  return (
    <aside className="relative flex h-full w-64 shrink-0 select-none flex-col border-r border-line bg-surface/80 backdrop-blur-xl">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-4">
        <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 shadow-glow">
          <ShieldCheck className="h-5 w-5 text-canvas" strokeWidth={2.4} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="font-display text-[15px] font-bold leading-tight tracking-tight text-ink">Procurement Auditor</div>
          <div className="font-mono text-3xs uppercase tracking-[0.16em] text-ink-3">Forensic console</div>
        </div>
        {onClose && (
          <button onClick={onClose} className="ml-auto rounded-md p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink lg:hidden" aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.label}>
            <div className="eyebrow mb-1.5 px-2.5">{group.label}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}

        {/* Modules waiting on post-award data */}
        <div>
          <button
            type="button"
            onClick={() => setIsNeedsAwardOpen((o) => !o)}
            aria-expanded={isNeedsAwardOpen || needsAwardActive}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-surface-2"
          >
            <span className="eyebrow">Needs Award Data</span>
            <span className="ml-auto rounded bg-risk-medium/15 px-1.5 py-0.5 text-3xs font-semibold text-risk-medium">Pending</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-ink-3 transition-transform ${isNeedsAwardOpen || needsAwardActive ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {(isNeedsAwardOpen || needsAwardActive) && (
            <div className="mt-1 space-y-0.5 animate-fade-up">
              {needsAwardItems.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* Live system status */}
      <div className="m-3 rounded-xl border border-line bg-surface-2/70 p-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            {apiOnline && <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-risk-low" />}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${apiOnline ? 'bg-risk-low' : apiDown ? 'bg-risk-critical' : 'bg-ink-3'}`}
            />
          </span>
          <span className="text-2xs font-semibold text-ink">{apiOnline ? 'Scoring engine online' : apiDown ? 'API unreachable' : 'Connecting…'}</span>
        </div>
        <div className="mt-2 flex items-center justify-between text-3xs">
          <span className="text-ink-3">Signed in as</span>
          <span className="font-semibold text-ink-2">{activeRole}</span>
        </div>
        {stats && (
          <div className="mt-1 flex items-center justify-between text-3xs">
            <span className="text-ink-3">Notices monitored</span>
            <span className="font-mono font-semibold text-ink-2">{stats.kpis.total_tenders.toLocaleString('en-IN')}</span>
          </div>
        )}
      </div>
    </aside>
  );
};
