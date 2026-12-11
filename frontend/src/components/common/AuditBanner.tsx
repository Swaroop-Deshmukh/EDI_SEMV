import React from 'react';
import { Scale } from 'lucide-react';

/** Standing disclaimer: academic prototype + risk scores prioritise review, not findings. */
export const AuditBanner: React.FC = () => (
  <aside
    aria-label="Academic prototype notice"
    className="flex items-center gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-1.5 text-3xs text-slate-700 md:px-6"
  >
    <Scale className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold uppercase tracking-wider text-amber-900">
      Academic Prototype
    </span>
    <span className="font-semibold text-slate-800">Public Procurement Audit Portal (GeM / CPPP Style)</span>
    <span className="hidden truncate text-slate-600 md:inline">
      · Risk scores are statistical audit indicators for review; they are not legal findings of wrongdoing.
    </span>
  </aside>
);
