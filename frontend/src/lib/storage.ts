'use client';

import { useSyncExternalStore } from 'react';

/**
 * localStorage as an external store for React.
 *
 * useStoredString returns `undefined` during server rendering and hydration, then the
 * stored value (or `null`) on the client. Writes through writeStorage notify every
 * subscriber in this tab, and the browser's `storage` event covers other tabs.
 */

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode, quota); state just won't persist.
  }
  listeners.forEach((l) => l());
}

export function useStoredString(key: string): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => readStorage(key),
    () => undefined,
  );
}
