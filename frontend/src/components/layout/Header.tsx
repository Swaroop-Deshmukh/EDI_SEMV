'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Bell,
  ChevronDown,
  LogOut,
  Check,
  Menu as MenuIcon,
  Settings,
  Landmark,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types';
import { useTranslation } from '@/i18n/LanguageContext';
import { Locale } from '@/i18n/translations';
import { Menu, MenuItem, MenuLabel } from '@/components/ui/Menu';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationsDrawer } from './NotificationsDrawer';

const LANGUAGES: { code: Locale; label: string; nativeName: string }[] = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'as', label: 'Assamese', nativeName: 'অসমীয়া' },
];

const NAV_ITEMS = [
  { label: 'Dashboard', href: '/overview' },
  { label: 'Procurement', href: '/procurement/contracts' },
  { label: 'Risk Analysis', href: '/risk-analysis' },
  { label: 'Vendors', href: '/entities/vendors' },
  { label: 'Documents', href: '/evidence/documents' },
  { label: 'Reports', href: '/reports/case-reports' },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/risk-analysis' && pathname.startsWith('/procurement/contracts/')) return true;
  if (href === '/procurement/contracts' && pathname.startsWith('/procurement/contracts/')) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const Header: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currentUser, activeRole, switchRole, logout, isDemoMode } = useAuth();
  const { locale, setLocale, t } = useTranslation();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');

  useEffect(() => {
    const size = fontScale === 'sm' ? '14px' : fontScale === 'lg' ? '17px' : '15px';
    document.documentElement.style.fontSize = size;
  }, [fontScale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = () => {
    logout();
    queryClient.clear();
    router.push('/');
  };

  const handleSwitchRole = async (role: UserRole) => {
    const result = await switchRole(role);
    if (result.ok) {
      queryClient.clear();
    } else if (result.error) {
      window.alert(result.error);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 w-full bg-white shadow-xs" role="banner">
        {/* Top Institutional Utility Bar */}
        <div className="border-b border-slate-200 bg-[#F1F4F8] text-[11px] text-slate-600">
          <div className="mx-auto flex h-8 max-w-[1320px] items-center justify-between px-4 md:px-6">
            <span className="font-medium text-slate-700 truncate">
              Public Procurement | Academic Initiative
            </span>
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-1 border-r border-slate-300 pr-3" aria-label="Text size">
                <button
                  type="button"
                  onClick={() => setFontScale('sm')}
                  className={`px-1 rounded ${fontScale === 'sm' ? 'font-bold text-[#0B2D5C]' : 'hover:text-slate-900'}`}
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale('md')}
                  className={`px-1 rounded ${fontScale === 'md' ? 'font-bold text-[#0B2D5C]' : 'hover:text-slate-900'}`}
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale('lg')}
                  className={`px-1 rounded ${fontScale === 'lg' ? 'font-bold text-[#0B2D5C]' : 'hover:text-slate-900'}`}
                >
                  A+
                </button>
              </div>

              <Menu
                label="Language"
                width="w-40"
                trigger={({ open, toggle }) => (
                  <button
                    onClick={toggle}
                    aria-expanded={open}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#0B2D5C]"
                  >
                    <span>{LANGUAGES.find((l) => l.code === locale)?.nativeName ?? 'English'}</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    <MenuLabel>Language</MenuLabel>
                    {LANGUAGES.map((l) => (
                      <MenuItem
                        key={l.code}
                        active={locale === l.code}
                        onSelect={() => {
                          setLocale(l.code);
                          close();
                        }}
                      >
                        <span className="flex-1">{l.nativeName}</span>
                        {locale === l.code && <Check className="h-3.5 w-3.5 text-[#0B2D5C]" />}
                      </MenuItem>
                    ))}
                  </>
                )}
              </Menu>

              <Link href="/settings" className="hidden sm:inline-flex items-center gap-1 border-l border-slate-300 pl-3 font-medium text-slate-700 hover:text-[#0B2D5C]">
                <Settings className="h-3 w-3" />
                Settings
              </Link>
            </div>
          </div>
        </div>

        {/* Masthead */}
        <div className="bg-white">
          <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-3 md:px-6">
            <Link href="/overview" className="flex items-center gap-3 min-w-0">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-[#0B2D5C] text-white">
                <Landmark className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold leading-tight text-[#0B2D5C] sm:text-lg truncate">
                  AI Public Procurement Auditor
                </div>
                <div className="text-[11px] font-medium text-slate-600 leading-tight">
                  सार्वजनिक खरीद लेखा परीक्षा
                </div>
                <div className="hidden text-[11px] text-slate-500 sm:block">
                  Intelligent procurement monitoring &amp; risk assessment
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                aria-label="Open global search"
                className="hidden md:inline-flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 hover:border-[#0B2D5C]"
              >
                <Search className="h-3.5 w-3.5 text-slate-500" />
                <span>Search OCID / Vendor</span>
                <kbd className="rounded border border-slate-300 bg-white px-1 text-[10px]">Ctrl K</kbd>
              </button>

              <button
                type="button"
                onClick={() => setIsNotifOpen(true)}
                aria-label={t.notifications}
                className="grid h-8 w-8 place-items-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B2D5C]"
              >
                <Bell className="h-4 w-4" />
              </button>

              <Menu
                label="Account"
                width="w-64"
                trigger={({ open, toggle }) => (
                  <button
                    onClick={toggle}
                    aria-expanded={open}
                    aria-haspopup="menu"
                    className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:border-[#0B2D5C]"
                  >
                    <UserCircle2 className="h-5 w-5 text-[#0B2D5C] shrink-0" />
                    <div className="hidden sm:block leading-tight">
                      <div className="text-xs font-semibold text-slate-900">{activeRole}</div>
                      <div className="text-[10px] text-slate-500">Academic Prototype</div>
                    </div>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              >
                {(close) => (
                  <>
                    <div className="mb-1 rounded bg-slate-50 px-3 py-2 border border-slate-100">
                      <p className="text-xs font-semibold text-slate-900">{currentUser.name}</p>
                      <p className="text-[11px] text-slate-500">{currentUser.email}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{currentUser.employeeId} · {activeRole}</p>
                    </div>
                    {isDemoMode && (
                      <>
                        <MenuLabel>Switch Demo Role</MenuLabel>
                        {(['Auditor', 'Senior Auditor', 'Administrator'] as UserRole[]).map((role) => (
                          <MenuItem
                            key={role}
                            active={activeRole === role}
                            onSelect={() => {
                              close();
                              handleSwitchRole(role);
                            }}
                          >
                            <span className="flex-1">{role}</span>
                            {activeRole === role && <Check className="h-3.5 w-3.5 text-[#0B2D5C]" />}
                          </MenuItem>
                        ))}
                        <div className="my-1 border-t border-slate-200" />
                      </>
                    )}
                    <MenuItem
                      onSelect={() => {
                        close();
                        router.push('/settings');
                      }}
                    >
                      <Settings className="h-3.5 w-3.5" /> Settings, Audit Logs &amp; Security
                    </MenuItem>
                    <MenuItem tone="danger" onSelect={handleLogout}>
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </MenuItem>
                  </>
                )}
              </Menu>

              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="grid h-8 w-8 place-items-center rounded-md border border-slate-200 text-slate-700 md:hidden"
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Tricolor Accent Rule */}
        <div className="grid h-[3px] w-full grid-cols-3" aria-hidden="true">
          <div className="bg-[#E67E22]" />
          <div className="bg-[#0B2D5C]" />
          <div className="bg-[#138808]" />
        </div>

        {/* Navy Horizontal Navigation Bar (6 Modules Only) */}
        <nav className="bg-[#0B2D5C] text-white" aria-label="Primary modules">
          <div className="mx-auto hidden max-w-[1320px] items-center gap-1 px-4 md:flex md:px-6">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative px-4 py-2.5 text-xs font-semibold tracking-wide transition-colors ${
                    active ? 'text-white bg-white/10' : 'text-slate-200 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#E67E22]" aria-hidden="true" />}
                </Link>
              );
            })}
          </div>

          {mobileOpen && (
            <div className="border-t border-white/15 px-4 py-2 space-y-1 md:hidden">
              {NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded px-3 py-2 text-xs font-semibold ${
                      active ? 'bg-white/15 text-white border-l-2 border-[#E67E22]' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/settings"
                onClick={() => setMobileOpen(false)}
                className="block rounded px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Settings &amp; Security
              </Link>
            </div>
          )}
        </nav>
      </header>

      {isSearchOpen && <GlobalSearchModal isOpen onClose={() => setIsSearchOpen(false)} />}
      <NotificationsDrawer isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
    </>
  );
};
