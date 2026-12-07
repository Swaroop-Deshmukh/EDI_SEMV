'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Landmark, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { SSO_NEXT_KEY, SSO_STATE_KEY, safeNext } from '@/lib/sso';

/** The identity provider redirects here with ?code=&state= (or ?error=). */
function SsoCallback() {
  const router = useRouter();
  const params = useSearchParams();
  const { completeSso } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const code = params.get('code');
  const state = params.get('state');
  const providerError = params.get('error_description') || params.get('error');

  // Problems visible from the URL alone are derived, not stored.
  const urlError = providerError
    ? `The identity provider declined the sign-in: ${providerError}`
    : !code || !state
      ? 'This page expects a response from the identity provider, and none was found.'
      : null;

  useEffect(() => {
    if (urlError || started.current || !code || !state) return;
    started.current = true; // an authorization code can be redeemed only once

    const expected = window.sessionStorage.getItem(SSO_STATE_KEY);
    const next = safeNext(window.sessionStorage.getItem(SSO_NEXT_KEY));
    window.sessionStorage.removeItem(SSO_STATE_KEY);
    window.sessionStorage.removeItem(SSO_NEXT_KEY);

    // Login-CSRF guard: only finish a sign-in this tab started.
    const finish =
      expected && expected === state
        ? completeSso(code, state)
        : Promise.resolve({ ok: false, error: 'This sign-in was not started from this browser tab. Please start again.' });

    finish.then((result) => {
      if (result.ok) router.replace(next);
      else setError(result.error ?? 'Sign-in failed.');
    });
  }, [code, state, urlError, completeSso, router]);

  const message = urlError ?? error;

  return (
    <div className="panel-glow w-full max-w-md p-8 text-center animate-fade-up">
      <span className={`mx-auto grid h-12 w-12 place-items-center rounded-2xl ${message ? 'bg-risk-critical/15 text-risk-critical' : 'bg-accent/15 text-accent'}`}>
        {message ? <AlertCircle className="h-6 w-6" aria-hidden="true" /> : <Landmark className="h-6 w-6" aria-hidden="true" />}
      </span>
      {message ? (
        <>
          <h1 className="mt-4 font-display text-xl font-semibold text-ink">Sign-in not completed</h1>
          <p role="alert" className="mt-2 text-sm text-ink-2">
            {message}
          </p>
          <Link href="/login" className="btn btn-ghost mt-6">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-xl font-semibold text-ink">Verifying your identity</h1>
          <p className="mt-2 flex items-center justify-center gap-2 text-sm text-ink-3" aria-live="polite">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Checking the signed response from your provider…
          </p>
        </>
      )}
    </div>
  );
}

export default function SsoCallbackPage() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="grid-backdrop absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
        <div className="absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 rounded-full bg-accent/10 blur-[100px]" />
      </div>
      <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-accent" aria-label="Loading" />}>
        <SsoCallback />
      </Suspense>
    </div>
  );
}
