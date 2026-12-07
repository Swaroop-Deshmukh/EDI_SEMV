'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Breadcrumbs } from './Breadcrumbs';
import { AuditBanner } from '../common/AuditBanner';
import { useAuth } from '@/context/AuthContext';

const PUBLIC_ROUTES = new Set(['/', '/login', '/login/sso']);

/** Ambient glow + engineering grid behind every authenticated screen. */
function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="grid-backdrop absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      <div className="absolute -top-40 left-1/3 h-[520px] w-[720px] rounded-full bg-accent/[0.08] blur-[120px]" />
      <div className="absolute -right-40 top-1/3 h-[420px] w-[520px] rounded-full bg-accent-2/[0.07] blur-[120px]" />
    </div>
  );
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuth();
  const [navOpenFor, setNavOpenFor] = useState<string | null>(null);
  // The mobile drawer closes itself whenever the route changes.
  const navOpen = navOpenFor === pathname;

  const isPublicRoute = PUBLIC_ROUTES.has(pathname);
  const mustSignIn = isReady && !isAuthenticated && !isPublicRoute;

  useEffect(() => {
    if (mustSignIn) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [mustSignIn, pathname, router]);

  if (isPublicRoute) {
    return <main className="min-h-screen w-full bg-canvas">{children}</main>;
  }

  // Never render protected content before the session is known to be valid.
  if (!isReady || !isAuthenticated) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-canvas" aria-busy="true">
        <Backdrop />
        <div className="flex flex-col items-center gap-3">
          <div className="relative grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-2 shadow-glow">
            <span className="absolute inset-0 animate-pulse-ring rounded-2xl bg-accent/40" />
            <ShieldCheck className="relative h-6 w-6 text-canvas" aria-hidden="true" />
          </div>
          <span className="font-mono text-3xs uppercase tracking-[0.2em] text-ink-3">Verifying session</span>
        </div>
      </main>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden font-sans">
      <Backdrop />

      {/* Desktop sidebar */}
      <div className="hidden lg:flex">
        <Sidebar />
      </div>

      {/* Mobile drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={() => setNavOpenFor(null)} aria-hidden="true" />
          <div className="relative h-full animate-fade-up">
            <Sidebar onNavigate={() => setNavOpenFor(null)} onClose={() => setNavOpenFor(null)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AuditBanner />
        <div className="flex-1 overflow-y-auto" id="main-scroll">
          <Header onOpenNav={() => setNavOpenFor(pathname)} />
          <Breadcrumbs />
          <main id="main-content" className="px-4 pb-10 pt-4 md:px-6">
            <div className="mx-auto max-w-[1400px] space-y-6 animate-fade-up">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
};
