'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Home } from 'lucide-react';
const SECTION_ONLY_PATHS = new Set(['/entities', '/procurement', '/investigations', '/reports', '/security', '/evidence']);

export const Breadcrumbs: React.FC = () => {
  const pathname = usePathname();
  if (pathname === '/login') return null;

  const segments = pathname.split('/').filter(Boolean);

  const isIdSegment = (s: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ||
    s.startsWith('ocds-') ||
    s.startsWith('DRAFT-') ||
    s.startsWith('INV-') ||
    s.length > 20;

  const formatSegment = (segment: string, prevSegment?: string) => {
    if (isIdSegment(segment)) {
      if (prevSegment === 'contracts' || prevSegment === 'tenders') return 'Tender Notice Details';
      if (prevSegment === 'investigations' || prevSegment === 'cases') return 'Investigation Dossier';
      if (prevSegment === 'buyers') return 'Department Profile';
      if (prevSegment === 'vendors') return 'Vendor Entity';
      return 'Record Details';
    }

    const dict: Record<string, string> = {
      overview: 'Detect Overview',
      investigations: 'Investigate',
      queue: 'Triage Queue',
      cases: 'My Cases',
      'create-case': 'Create Case',
      procurement: 'Reference',
      contracts: 'Tender Search',
      entities: 'Reference',
      buyers: 'Buyer Authorities',
      vendors: 'Vendors',
      security: 'Admin',
      'audit-log': 'System Audit Log',
      reports: 'Reports',
      'case-reports': 'Case Reports',
      exported: 'Exported Dossiers',
      'needs-award-data': 'Data Prerequisites',
    };

    if (dict[segment.toLowerCase()]) {
      return dict[segment.toLowerCase()];
    }

    return segment
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center space-x-1.5 overflow-x-auto px-4 pt-4 text-2xs text-ink-3 select-none md:px-6"
    >
      <Link
        href="/overview"
        className="flex shrink-0 items-center gap-1 transition-colors hover:text-accent"
        aria-label="Overview Home"
      >
        <Home className="h-3 w-3" aria-hidden="true" />
        <span className="font-semibold text-ink-2">Audit Desk</span>
      </Link>

      {segments.map((segment, index) => {
        const href = `/${segments.slice(0, index + 1).join('/')}`;
        const isLast = index === segments.length - 1;
        // Section prefixes like /entities have no page of their own, so they are not links.
        const isSectionOnly = SECTION_ONLY_PATHS.has(href);
        const prevSegment = index > 0 ? segments[index - 1] : undefined;
        const formatted = formatSegment(segment, prevSegment);

        return (
          <React.Fragment key={href}>
            <ChevronRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
            {isLast || isSectionOnly ? (
              <span
                className={isLast ? 'max-w-[280px] truncate font-semibold text-ink' : 'max-w-[180px] truncate'}
                aria-current={isLast ? 'page' : undefined}
              >
                {formatted}
              </span>
            ) : (
              <Link
                href={href}
                className="max-w-[180px] truncate transition-colors hover:text-accent"
              >
                {formatted}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
