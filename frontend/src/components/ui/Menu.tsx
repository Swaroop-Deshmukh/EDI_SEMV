'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Dropdown with a trigger. Closes on outside click, Escape, or item selection,
 * and returns focus to the trigger when closed with Escape.
 */
export function Menu({
  trigger,
  label,
  children,
  align = 'right',
  width = 'w-56',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  label: string;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector<HTMLElement>('[data-menu-trigger] button, button[data-menu-trigger]')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <div data-menu-trigger>{trigger({ open, toggle: () => setOpen((o) => !o) })}</div>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} z-50 mt-2 ${width} origin-top animate-fade-up overflow-hidden rounded-xl border border-line bg-surface/95 p-1 shadow-panel backdrop-blur-xl`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  onSelect,
  children,
  active,
  tone = 'default',
}: {
  onSelect: () => void;
  children: React.ReactNode;
  active?: boolean;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
        tone === 'danger' ? 'text-risk-critical hover:bg-risk-critical/10' : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
      } ${active ? 'bg-accent/10 text-ink' : ''}`}
    >
      {children}
    </button>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow px-2.5 pb-1 pt-1.5">{children}</div>;
}
