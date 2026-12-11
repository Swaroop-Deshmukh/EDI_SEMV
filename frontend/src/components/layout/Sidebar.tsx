'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FileSpreadsheet,
  ShieldAlert,
  Building2,
  FileSearch,
  FileBarChart,
  Settings,
  Landmark,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useStatsOverview } from '@/api/hooks';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/procurement/contracts' && pathname.startsWith('/procurement/contracts/')) {
    return false;
  }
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
      className={`group relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
        active
          ? 'bg-[#0F3264] text-white shadow-xs'
          : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F3264]'
      }`}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#E67E22]"
        />
      )}
      <Icon
        className={`h-4 w-4 shrink-0 ${active ? 'text-[#F59E0B]' : 'text-slate-500 group-hover:text-[#0F3264]'}`}
        aria-hidden="true"
      />
      <span className="truncate">{item.label}</span>
      {item.badge && (
        <span
          className={`ml-auto rounded px-1.5 py-0.5 font-mono text-3xs font-bold ${
            active ? 'bg-white/15 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

export const Sidebar: React.FC<{ onNavigate?: () => void; onClose?: () => void }> = ({ onNavigate, onClose }) => {
  const pathname = usePathname();
  const { data: stats, isSuccess: apiOnline, isError: apiDown } = useStatsOverview();

  const elevated = stats ? stats.kpis.high_risk_count + stats.kpis.critical_risk_count : undefined;

  const mainNav: NavItem[] = [
    { label: 'Dashboard', href: '/overview', icon: LayoutDashboard },
    {
      label: 'Procurement Records',
      href: '/procurement/contracts',
      icon: FileSpreadsheet,
      badge: elevated !== undefined ? elevated.toLocaleString('en-IN') : undefined,
    },
    { label: 'Risk Analysis', href: '/risk-analysis', icon: ShieldAlert },
    { label: 'Vendor & Department Analysis', href: '/entities/vendors', icon: Building2 },
    { label: 'Document Analysis', href: '/evidence/documents', icon: FileSearch },
    { label: 'Audit Reports', href: '/reports/case-reports', icon: FileBarChart },
  ];

  const isRiskDetail = pathname.startsWith('/procurement/contracts/');

  return (
    <aside className="relative flex h-full w-64 shrink-0 select-none flex-col border-r border-slate-200 bg-white">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-[#0F3264] text-white">
          <Landmark className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold leading-tight text-[#0F3264]">Procurement Auditor</div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Academic Prototype
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="ml-auto rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Audit Modules
        </div>
        {mainNav.map((item) => {
          const overrideActive = item.href === '/risk-analysis' && isRiskDetail;
          if (overrideActive) {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current="page"
                className="group relative flex items-center gap-2.5 rounded-md bg-[#0F3264] px-3 py-2 text-[13px] font-medium text-white shadow-xs"
              >
                <span aria-hidden="true" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#E67E22]" />
                <Icon className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          }
          return <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />;
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-2">
        <NavLink
          item={{ label: 'Settings', href: '/settings', icon: Settings }}
          pathname={pathname}
          onNavigate={onNavigate}
        />
        <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-[11px] border border-slate-200">
          <span className="font-medium text-slate-600">API Status</span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <span
              className={`h-2 w-2 rounded-full ${
                apiDown ? 'bg-red-600' : apiOnline ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            {apiDown ? 'Offline' : apiOnline ? 'Connected' : 'Checking'}
          </span>
        </div>
      </div>
    </aside>
  );
};
