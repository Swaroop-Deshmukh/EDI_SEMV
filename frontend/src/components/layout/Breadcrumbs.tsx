'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, ChevronRight, Home } from 'lucide-react';

const SECTION_ONLY_PATHS = new Set(['/entities', '/procurement', '/investigations', '/reports', '/security', '/evidence']);

export const Breadcrumbs: React.FC = () => {
  const pathname = usePathname();
  if (pathname === '/login') return null;

  const segments = pathname.split('/').filter(Boolean);

  const isIdSegment = (s: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ||
    s.startsWith('ocds-') ||
    s.length > 20;

  const formatSegment = (segment: string, prevSegment?: string) => {
    if (isIdSegment(segment)) {
      if (prevSegment === 'contracts' || prevSegment === 'tenders') return 'Tender Risk Analysis';
      if (prevSegment === 'vendors') return 'Vendor Profile';
      return 'Record Details';
    }

    const dict: Record<string, string> = {
      overview: 'Procurement Dashboard',
      'risk-analysis': 'Risk Analysis',
      procurement: 'Procurement',
      contracts: 'Procurement Records',
      entities: 'Entities',
      vendors: 'Vendor & Department Analysis',
      evidence: 'Documents',
      documents: 'Document Analysis',
      reports: 'Reports',
      'case-reports': 'Audit Reports',
      settings: 'Settings',
    };

    if (dict[segment.toLowerCase()]) {
      return dict[segment.toLowerCase()];
    }

    return segment.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
      <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 overflow-x-auto select-none">
        <Link href="/overview" className="flex shrink-0 items-center gap-1 hover:text-[#0B2D5C]">
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-medium">Home</span>
        </Link>

        {segments.map((segment, index) => {
          const href = `/${segments.slice(0, index + 1).join('/')}`;
          const isLast = index === segments.length - 1;
          const isSectionOnly = SECTION_ONLY_PATHS.has(href);
          const prevSegment = index > 0 ? segments[index - 1] : undefined;
          const formatted = formatSegment(segment, prevSegment);

          return (
            <React.Fragment key={href}>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
              {isLast || isSectionOnly ? (
                <span className={isLast ? 'font-semibold text-slate-800 truncate max-w-[260px]' : 'truncate max-w-[180px]'}>
                  {formatted}
                </span>
              ) : (
                <Link href={href} className="truncate max-w-[180px] hover:text-[#0B2D5C]">
                  {formatted}
                </Link>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
        <span>FY 2016–2026</span>
      </div>
    </div>
  );
};
