'use client';

import React, { createContext, useContext } from 'react';
import { useStoredString, writeStorage } from '@/lib/storage';
import { Locale, Translations, translations } from './translations';

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextType>({
  locale: 'en',
  setLocale: () => {},
  t: translations.en,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = useStoredString('gov_auditor_locale');
  const locale: Locale = saved === 'hi' || saved === 'as' ? saved : 'en';
  const setLocale = (newLocale: Locale) => writeStorage('gov_auditor_locale', newLocale);

  return (
    <LanguageContext.Provider
      value={{
        locale,
        setLocale,
        t: translations[locale] || translations.en,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => useContext(LanguageContext);
