'use client';

import React, { useState } from 'react';
import { Search, Bell, Shield, User, ChevronDown, LogOut, Check, Globe } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types';
import { useTranslation } from '@/i18n/LanguageContext';
import { Locale } from '@/i18n/translations';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationsDrawer } from './NotificationsDrawer';

export const Header: React.FC = () => {
  const router = useRouter();
  const { currentUser, activeRole, switchRole, logout } = useAuth();
  const { locale, setLocale, t } = useTranslation();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const languages: { code: Locale; label: string; nativeName: string }[] = [
    { code: 'en', label: 'English', nativeName: 'English' },
    { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
    { code: 'as', label: 'Assamese', nativeName: 'অসমীয়া' },
  ];

  return (
    <>
      <header
        className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4 shrink-0 shadow-2xs z-20"
        role="banner"
      >
        {/* Left: Global Search Trigger */}
        <div className="flex-1 max-w-lg">
          <button
            onClick={() => setIsSearchOpen(true)}
            aria-label="Open global search dialog"
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-slate-500 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-md transition-colors text-left focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>{t.searchPlaceholder}</span>
            </div>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-2xs font-mono bg-white text-slate-500 rounded border border-slate-300">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center gap-2.5">
          {/* Language Switcher */}
          <div className="relative">
            <button
              onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
              aria-expanded={isLangMenuOpen}
              aria-haspopup="true"
              aria-label="Change language"
              className="flex items-center gap-1.5 px-2.5 py-1 text-2xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <Globe className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              <span className="font-semibold text-slate-900 uppercase">{locale}</span>
              <ChevronDown className="w-3 h-3 text-slate-500" aria-hidden="true" />
            </button>

            {isLangMenuOpen && (
              <div
                className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-50 text-xs"
                role="menu"
                onMouseLeave={() => setIsLangMenuOpen(false)}
              >
                <div className="px-3 py-1.5 text-2xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  Select Language
                </div>
                {languages.map((l) => (
                  <button
                    key={l.code}
                    role="menuitem"
                    onClick={() => {
                      setLocale(l.code);
                      setIsLangMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    <span>{l.nativeName} ({l.label})</span>
                    {locale === l.code && <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Role Switcher */}
          <div className="relative">
            <button
              onClick={() => setIsRoleMenuOpen(!isRoleMenuOpen)}
              aria-expanded={isRoleMenuOpen}
              aria-haspopup="true"
              aria-label="Change active role"
              className="flex items-center gap-1.5 px-2.5 py-1 text-2xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <Shield className="w-3.5 h-3.5 text-slate-800" aria-hidden="true" />
              <span className="hidden sm:inline text-slate-500">{t.role}:</span>
              <span className="font-semibold text-slate-900">{activeRole}</span>
              <ChevronDown className="w-3 h-3 text-slate-500" aria-hidden="true" />
            </button>

            {isRoleMenuOpen && (
              <div
                className="absolute right-0 mt-1 w-52 bg-white border border-slate-200 rounded-md shadow-lg py-1 z-50 text-xs"
                role="menu"
                onMouseLeave={() => setIsRoleMenuOpen(false)}
              >
                <div className="px-3 py-1.5 text-2xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  Switch Auditor Persona
                </div>
                {(['Auditor', 'Senior Auditor', 'Administrator'] as UserRole[]).map((role) => (
                  <button
                    key={role}
                    role="menuitem"
                    onClick={() => {
                      switchRole(role);
                      setIsRoleMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    <span>{role}</span>
                    {activeRole === role && <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notifications Trigger */}
          <button
            onClick={() => setIsNotifOpen(true)}
            className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
            aria-label={t.notifications}
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-amber-500 rounded-full ring-2 ring-white" />
          </button>

          <div className="h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* User Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              aria-expanded={isUserMenuOpen}
              aria-haspopup="true"
              aria-label="User account menu"
              className="flex items-center gap-2 p-1 pl-2 hover:bg-slate-100 rounded-md transition-colors text-left focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                {currentUser.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .substring(0, 2)}
              </div>
              <div className="hidden md:block text-left">
                <div className="text-2xs font-semibold text-slate-900 leading-tight">
                  {currentUser.name}
                </div>
                <div className="text-3xs text-slate-500 font-mono leading-tight">
                  {currentUser.employeeId}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            </button>

            {isUserMenuOpen && (
              <div
                className="absolute right-0 mt-1 w-64 bg-white border border-slate-200 rounded-md shadow-lg py-1.5 z-50 text-xs"
                role="menu"
                onMouseLeave={() => setIsUserMenuOpen(false)}
              >
                <div className="px-3 py-2 border-b border-slate-100 bg-slate-50">
                  <p className="font-semibold text-slate-900">{currentUser.name}</p>
                  <p className="text-2xs text-slate-500">{currentUser.email}</p>
                  <p className="text-2xs text-slate-500 mt-1">{currentUser.department}</p>
                </div>
                <button
                  role="menuitem"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    router.push('/settings');
                  }}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>{t.profile}</span>
                </button>
                <div className="border-t border-slate-100 my-1" />
                <button
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-red-50 text-red-700 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5 text-red-500" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Global Modals */}
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <NotificationsDrawer isOpen={isNotifOpen} onClose={() => setIsNotifOpen(false)} />
    </>
  );
};
