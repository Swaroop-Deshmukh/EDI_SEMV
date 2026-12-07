'use client';

import { useCallback, useEffect } from 'react';
import { useStoredString, writeStorage } from './storage';

import { THEME_STORAGE_KEY } from './themeKey';

export { THEME_STORAGE_KEY };
export type Theme = 'dark' | 'light';

/** Current theme (dark by default) and a setter that persists it and updates <html>. */
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void } {
  const stored = useStoredString(THEME_STORAGE_KEY);
  const theme: Theme = stored === 'light' ? 'light' : 'dark';

  // Keep the <html> class in sync, including changes made in another tab.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback((t: Theme) => writeStorage(THEME_STORAGE_KEY, t), []);
  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [setTheme, theme]);
  return { theme, setTheme, toggle };
}
