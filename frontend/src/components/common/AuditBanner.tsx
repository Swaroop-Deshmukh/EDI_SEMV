import React from 'react';
import { Scale } from 'lucide-react';

/** Standing disclaimer: risk scores prioritise review; they are not findings. */
export const AuditBanner: React.FC = () => (
  <aside
    aria-label="Official audit notice"
    className="flex items-center gap-2 border-b border-line bg-gradient-to-r from-accent/[0.07] via-transparent to-accent-2/[0.07] px-4 py-1.5 text-3xs text-ink-3 md:px-6"
  >
    <Scale className="h-3.5 w-3.5 shrink-0 text-risk-medium" aria-hidden="true" />
    <span className="font-semibold uppercase tracking-[0.16em] text-ink-2">Official audit workspace</span>
    <span className="hidden truncate md:inline">
      · Risk scores are investigative leads that support auditor judgement. They are not legal findings of wrongdoing.
    </span>
  </aside>
);
