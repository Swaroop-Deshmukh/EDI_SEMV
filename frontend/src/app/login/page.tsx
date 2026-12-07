'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ChevronLeft,
  Landmark,
  Loader2,
  Radar,
  Network,
  FileSearch,
  ScrollText,
  AlertCircle,
  type LucideIcon,
} from 'lucide-react';
import { useAuth, DEMO_PASSWORD } from '@/context/AuthContext';
import { useTheme } from '@/lib/theme';
import { apiClient } from '@/api/client';
import { UserRole, SYSTEM_USERS } from '@/types';
import { SSO_NEXT_KEY, SSO_STATE_KEY, safeNext } from '@/lib/sso';

const CAPABILITIES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Radar, title: 'Risk triage', body: 'Every notice scored 0–100 against explainable red-flag indicators.' },
  { icon: Network, title: 'Relationship intelligence', body: 'Repeat winners and shared projects mapped as a network.' },
  { icon: ScrollText, title: 'Tamper-evident trail', body: 'Each case action is recorded in a hash-chained audit log.' },
];

const PERSONAS: { role: UserRole; label: string }[] = [
  { role: 'Senior Auditor', label: 'Senior Auditor' },
  { role: 'Auditor', label: 'Investigator' },
  { role: 'Administrator', label: 'Administrator' },
];

function initials(name: string) {
  return name
    .replace(/^(Dr\.|Mr\.|Ms\.)\s+/, '')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
}

export default function LoginPage() {
  const router = useRouter();
  const { login, isDemoMode } = useAuth();
  useTheme(); // keeps the html theme class in sync on this public route

  const [userId, setUserId] = useState(isDemoMode ? 'SAUD-1092' : '');
  const [password, setPassword] = useState(isDemoMode ? DEMO_PASSWORD : '');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(isDemoMode ? 'Senior Auditor' : null);
  const [isLoading, setIsLoading] = useState(false);
  const [ssoStarting, setSsoStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: sso } = useQuery({
    queryKey: ['sso-config'],
    queryFn: () => apiClient.getSsoConfig(),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const pickPersona = (role: UserRole) => {
    setSelectedRole(role);
    const persona = SYSTEM_USERS.find((u) => u.role === role);
    if (persona) {
      setUserId(persona.employeeId);
      setPassword(DEMO_PASSWORD);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    const result = await login(userId, password);
    if (!result.ok) {
      setIsLoading(false);
      setError(result.error || 'Sign-in failed.');
      return;
    }
    router.push(safeNext(new URLSearchParams(window.location.search).get('next')));
  };

  const startSso = async () => {
    setError(null);
    setSsoStarting(true);
    try {
      const { authorization_url, state } = await apiClient.ssoAuthorize();
      // Bound to this browser tab; the callback page refuses a state it did not start.
      window.sessionStorage.setItem(SSO_STATE_KEY, state);
      window.sessionStorage.setItem(SSO_NEXT_KEY, safeNext(new URLSearchParams(window.location.search).get('next')));
      window.location.assign(authorization_url);
    } catch {
      setSsoStarting(false);
      setError('Could not start government SSO. Try again or use your audit credentials.');
    }
  };

  return (
    <div className="relative grid min-h-screen grid-cols-1 overflow-hidden lg:grid-cols-[1.1fr_1fr]">
      {/* Brand / intelligence panel */}
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="grid-backdrop absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
          <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-[110px]" />
          <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-accent-2/10 blur-[90px]" />
        </div>

        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 shadow-glow">
            <ShieldCheck className="h-5 w-5 text-canvas" aria-hidden="true" />
          </span>
          <div>
            <div className="font-display text-sm font-semibold tracking-tight text-ink">AI Public Procurement Auditor</div>
            <div className="font-mono text-3xs uppercase tracking-[0.18em] text-ink-3">Assam · Integrity Intelligence</div>
          </div>
        </div>

        {/* Radar visual */}
        <div className="relative mx-auto my-10 aspect-square w-full max-w-[340px]" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25].map((s) => (
            <div key={s} className="absolute rounded-full border border-accent/20" style={{ inset: `${(1 - s) * 50}%` }} />
          ))}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgb(var(--accent)/0.28)_40deg,transparent_70deg)] animate-[spin_6s_linear_infinite]" />
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-accent/15" />
          <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-accent/15" />
          {[
            { x: 68, y: 30, c: 'bg-risk-critical' },
            { x: 30, y: 62, c: 'bg-risk-high' },
            { x: 58, y: 72, c: 'bg-risk-medium' },
            { x: 38, y: 34, c: 'bg-risk-low' },
            { x: 78, y: 58, c: 'bg-risk-low' },
          ].map((b, i) => (
            <span key={i} className="absolute" style={{ left: `${b.x}%`, top: `${b.y}%` }}>
              <span className={`absolute -left-1 -top-1 h-2 w-2 rounded-full ${b.c}`} />
              <span className={`absolute -left-1 -top-1 h-2 w-2 animate-ping rounded-full opacity-60 ${b.c}`} style={{ animationDelay: `${i * 0.4}s` }} />
            </span>
          ))}
          <div className="absolute inset-[42%] grid place-items-center rounded-full bg-surface ring-1 ring-accent/40 shadow-glow">
            <FileSearch className="h-6 w-6 text-accent" />
          </div>
        </div>

        <div className="relative space-y-6">
          <div>
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink">
              See the <span className="text-gradient">patterns</span> behind
              <br /> public spending.
            </h2>
            <p className="mt-2 max-w-md text-sm text-ink-2">
              A triage console for auditors. It ranks procurement notices, explains each red flag, and keeps an evidence-grade trail.
            </p>
          </div>
          <ul className="grid gap-3">
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold text-ink">{title}</span>
                  <span className="block text-2xs text-ink-3">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Sign-in */}
      <section className="relative flex items-center justify-center px-5 py-10 sm:px-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 lg:hidden">
          <div className="absolute -top-32 left-1/2 h-80 w-[520px] -translate-x-1/2 rounded-full bg-accent/10 blur-[100px]" />
        </div>

        <div className="relative w-full max-w-[420px] animate-fade-up">
          <Link href="/" className="mb-8 inline-flex items-center gap-1 text-xs font-medium text-ink-3 transition-colors hover:text-ink">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Back to portal
          </Link>

          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Sign in</h1>
          <p className="mt-1 text-sm text-ink-3">Access the auditor workspace.</p>

          {/* Government SSO */}
          {sso?.enabled && (
            <>
              <button type="button" onClick={startSso} disabled={ssoStarting} className="btn btn-primary mt-7 h-11 w-full">
                {ssoStarting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Landmark className="h-4 w-4" aria-hidden="true" />}
                Continue with {sso.provider_name}
              </button>
              <div className="my-6 flex items-center gap-3 text-3xs font-semibold uppercase tracking-[0.18em] text-ink-3">
                <span className="h-px flex-1 bg-line" />
                or audit credentials
                <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          {isDemoMode && (
            <fieldset className={sso?.enabled ? '' : 'mt-7'}>
              <legend className="eyebrow mb-2">Demo personas</legend>
              <div className="grid grid-cols-3 gap-2">
                {PERSONAS.map(({ role, label }) => {
                  const persona = SYSTEM_USERS.find((u) => u.role === role);
                  const active = selectedRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => pickPersona(role)}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-all ${
                        active ? 'border-accent/60 bg-accent/10 shadow-glow' : 'border-line bg-surface hover:border-ink-3/40'
                      }`}
                    >
                      <span className={`grid h-8 w-8 place-items-center rounded-full font-mono text-3xs font-semibold ${active ? 'bg-accent text-canvas' : 'bg-surface-2 text-ink-2'}`}>
                        {persona ? initials(persona.name) : '?'}
                      </span>
                      <span className={`text-2xs font-semibold ${active ? 'text-ink' : 'text-ink-2'}`}>{label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-3xs text-ink-3">
                Fills in a seeded account. Password <span className="font-mono text-ink-2">{DEMO_PASSWORD}</span>. Demo accounts are never created in production.
              </p>
            </fieldset>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate={false}>
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-risk-critical/40 bg-risk-critical/10 px-3 py-2.5 text-xs text-ink">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-critical" aria-hidden="true" />
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-id" className="text-xs font-medium text-ink-2">
                Employee ID or email
              </label>
              <input
                id="login-id"
                type="text"
                required
                autoComplete="username"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="SAUD-1092 or name@audit.gov.in"
                className="field h-11"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-ink-2">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="field h-11 pr-11 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-ink-3 hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isLoading} className={`btn h-11 w-full ${sso?.enabled ? 'btn-ghost' : 'btn-primary'}`}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Lock className="h-4 w-4" aria-hidden="true" />}
              {isLoading ? 'Verifying…' : 'Sign in'}
              {!isLoading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>

          <p className="mt-6 text-center text-3xs text-ink-3">
            {sso && !sso.enabled ? 'Government SSO is not configured on this deployment. ' : ''}
            Access is limited to authorised audit staff, and all activity is logged. Forgot your password? Contact your administrator.
          </p>
        </div>
      </section>
    </div>
  );
}
