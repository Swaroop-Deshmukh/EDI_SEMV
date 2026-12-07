'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Search, Bell, Shield, ChevronDown, LogOut, Check, Globe, Menu as MenuIcon, Moon, Sun, Settings, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types';
import { useTranslation } from '@/i18n/LanguageContext';
import { Locale } from '@/i18n/translations';
import { useTheme } from '@/lib/theme';
import { Menu, MenuItem, MenuLabel } from '@/components/ui/Menu';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationsDrawer } from './NotificationsDrawer';

const LANGUAGES: { code: Locale; label: string; nativeName: string }[] = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'as', label: 'Assamese', nativeName: 'অসমীয়া' },
];

function initials(name: string): string {
  return name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

const iconButton =
  'grid h-9 w-9 place-items-center rounded-lg border border-line bg-surface-2/70 text-ink-2 transition-colors hover:border-accent/40 hover:text-ink';

export const Header: React.FC<{ onOpenNav?: () => void }> = ({ onOpenNav }) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currentUser, activeRole, switchRole, logout, isDemoMode } = useAuth();
  const { locale, setLocale, t } = useTranslation();
  const { theme, toggle: toggleTheme } = useTheme();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Ctrl/⌘ + K opens global search from anywhere.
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
      // Responses differ by role (PII masking, permissions), so drop everything cached.
      queryClient.clear();
    } else if (result.error) {
      window.alert(result.error);
    }
  };

  return (
    <>
      <header
        className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-canvas/70 px-4 backdrop-blur-xl md:px-6"
        role="banner"
      >
        {onOpenNav && (
          <button onClick={onOpenNav} className={`${iconButton} lg:hidden`} aria-label="Open navigation menu">
            <MenuIcon className="h-4 w-4" />
          </button>
        )}

        {/* Command search */}
        <button
          onClick={() => setIsSearchOpen(true)}
          aria-label="Open global search dialog"
          className="group flex h-9 max-w-md flex-1 items-center gap-2.5 rounded-lg border border-line bg-surface-2/70 px-3 text-left text-xs text-ink-3 transition-colors hover:border-accent/40"
        >
          <Search className="h-4 w-4 text-ink-3 group-hover:text-accent" aria-hidden="true" />
          <span className="truncate">{t.searchPlaceholder}</span>
          <kbd className="ml-auto hidden items-center gap-0.5 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-3xs text-ink-3 sm:inline-flex">
            Ctrl K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className={iconButton}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <Menu
            label="Language"
            width="w-48"
            trigger={({ open, toggle }) => (
              <button
                onClick={toggle}
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="Change language"
                className={`${iconButton} w-auto gap-1.5 px-2.5`}
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                <span className="text-2xs font-bold uppercase">{locale}</span>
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
                    <span className="text-3xs text-ink-3">{l.label}</span>
                    {locale === l.code && <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />}
                  </MenuItem>
                ))}
              </>
            )}
          </Menu>

          {isDemoMode && (
            <Menu
              label="Demo persona"
              width="w-60"
              trigger={({ open, toggle }) => (
                <button
                  onClick={toggle}
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label="Change active role"
                  className={`${iconButton} hidden w-auto gap-1.5 px-2.5 sm:flex`}
                >
                  <Shield className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span className="text-2xs font-semibold text-ink">{activeRole}</span>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            >
              {(close) => (
                <>
                  <MenuLabel>Switch demo persona</MenuLabel>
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
                      {activeRole === role && <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />}
                    </MenuItem>
                  ))}
                  <p className="px-2.5 pb-1.5 pt-1 text-3xs leading-relaxed text-ink-3">
                    Signs in to that persona&apos;s seeded demo account. The server checks every request.
                  </p>
                </>
              )}
            </Menu>
          )}

          <button onClick={() => setIsNotifOpen(true)} className={`${iconButton} relative`} aria-label={t.notifications}>
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>

          <Menu
            label="Account"
            width="w-64"
            trigger={({ open, toggle }) => (
              <button
                onClick={toggle}
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="Open user menu"
                className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-surface-2"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent/80 to-accent-2/80 text-2xs font-bold text-canvas">
                  {initials(currentUser.name)}
                </span>
                <span className="hidden text-left md:block">
                  <span className="block text-xs font-semibold leading-tight text-ink">{currentUser.name}</span>
                  <span className="block font-mono text-3xs leading-tight text-ink-3">{currentUser.employeeId}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="mb-1 rounded-lg bg-surface-2 px-3 py-2.5">
                  <p className="text-xs font-semibold text-ink">{currentUser.name}</p>
                  <p className="text-2xs text-ink-3">{currentUser.email}</p>
                  <p className="mt-1 text-2xs text-ink-3">{currentUser.department}</p>
                </div>
                <MenuItem
                  onSelect={() => {
                    close();
                    router.push('/security/center');
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Session & permissions
                </MenuItem>
                <MenuItem
                  onSelect={() => {
                    close();
                    router.push('/settings');
                  }}
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" /> {t.profile}
                </MenuItem>
                <div className="my-1 border-t border-line" />
                <MenuItem tone="danger" onSelect={handleLogout}>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Logout
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      </header>

      {isSearchOpen && <GlobalSearchModal isOpen onClose={() => setIsSearchOpen(false)} />}
      <NotificationsDrawer isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
    </>
  );
};
