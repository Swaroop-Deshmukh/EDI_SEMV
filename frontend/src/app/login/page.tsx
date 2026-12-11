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
      <aside className="relative hidden border-r border-slate-200 bg-[#0F3264] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-white/10">
            <ShieldCheck className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">AI Public Procurement Auditor</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">
              Academic Prototype · GeM / CPPP Style
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-white">
              Public Procurement Risk Screening &amp; Audit Portal
            </h2>
            <p className="mt-2 max-w-md text-sm text-slate-200">
              Statistical triage across Assam tender notices, vendor award links, and invoice document verification.
            </p>
          </div>
          <ul className="grid gap-3">
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3 rounded-md border border-white/15 bg-white/5 p-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded bg-[#E67E22]/20 text-[#F59E0B]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-xs font-semibold text-white">{title}</span>
                  <span className="block text-2xs text-slate-300">{body}</span>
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
