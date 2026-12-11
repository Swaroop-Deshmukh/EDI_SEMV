'use client';

import { useCallback, useEffect } from 'react';
import { writeStorage } from './storage';
import { THEME_STORAGE_KEY } from './themeKey';

export { THEME_STORAGE_KEY };
export type Theme = 'light';

/** Enforce consistent light government theme across all pages (prevents stale dark-mode persistence). */
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void } {
  const theme: Theme = 'light';

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.dataset.theme = 'light';
    try {
      if (localStorage.getItem(THEME_STORAGE_KEY) !== 'light') {
        writeStorage(THEME_STORAGE_KEY, 'light');
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const setTheme = useCallback(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.dataset.theme = 'light';
    writeStorage(THEME_STORAGE_KEY, 'light');
  }, []);

  return { theme, setTheme, toggle: setTheme };
}
