'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { Header } from './Header';
import { Breadcrumbs } from './Breadcrumbs';
import { useAuth } from '@/context/AuthContext';

const PUBLIC_ROUTES = new Set(['/', '/login', '/login/sso']);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuth();

  const isPublicRoute = PUBLIC_ROUTES.has(pathname);
  const mustSignIn = isReady && !isAuthenticated && !isPublicRoute;

  useEffect(() => {
    if (mustSignIn) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [mustSignIn, pathname, router]);

  if (isPublicRoute) {
    return <main className="min-h-screen w-full bg-[#F4F6F9] text-slate-900">{children}</main>;
  }

  if (!isReady || !isAuthenticated) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#F4F6F9]" aria-busy="true">
        <div className="flex flex-col items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-lg bg-[#0B2D5C] text-white">
            <Landmark className="h-6 w-6" aria-hidden="true" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Verifying auditor session...
          </span>
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F9] text-slate-900 font-sans">
      <Header />
      <div className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-10 pt-3 md:px-6">
        <Breadcrumbs />
        <main id="main-content" className="mt-3 space-y-5">
          {children}
        </main>
      </div>
      <footer className="mt-auto bg-[#0B2D5C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-4 md:px-6">
          <div className="text-xs font-bold">AI Public Procurement Auditor</div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            Academic Prototype · Inspired by GeM / CPPP Public Procurement Portals
          </div>
          <div className="mt-3 border-t border-white/15 pt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            <span>Academic prototype</span>
            <span aria-hidden="true">|</span>
            <Link href="/settings" className="hover:text-white hover:underline">Settings &amp; Audit Logs</Link>
            <span aria-hidden="true">|</span>
            <Link href="/settings?tab=technical" className="hover:text-white hover:underline">Data Sources &amp; Limitations</Link>
            <span aria-hidden="true">|</span>
            <span>Disclaimer: Risk scores are screening indicators, not findings of wrongdoing.</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
