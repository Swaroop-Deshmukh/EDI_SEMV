'use client';

import React from 'react';
import { Share2, Info, ArrowRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

interface NetworkGraphProps {
  initialFocusNodeId?: string;
  onSelectNode?: (node: any) => void;
  height?: number;
}

export const NetworkGraph: React.FC<NetworkGraphProps> = ({
  height = 420,
}) => {
  return (
    <div
      style={{ minHeight: `${height}px` }}
      className="w-full flex flex-col items-center justify-center p-8 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center"
      role="region"
      aria-label="Network Analysis Status"
    >
      <div className="w-14 h-14 rounded-full bg-slate-200/70 flex items-center justify-center text-slate-500 mb-4 shadow-2xs">
        <Share2 className="w-7 h-7" aria-hidden="true" />
      </div>

      <h3 className="text-base font-bold text-slate-900 tracking-tight">
        Data Not Available Yet
      </h3>

      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 mt-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-full">
        <Info className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
        Multi-Entity Graph Integration Pending
      </div>

      <p className="max-w-md text-xs text-slate-600 mt-3 leading-relaxed">
        Collusion network mapping and director-vendor link graphs require corporate registry integration (MCA-21 and GSTIN cross-matching). This data source is not yet available in the live OCDS pipeline.
      </p>

      <p className="max-w-md text-2xs text-slate-400 mt-2">
        In accordance with audit system integrity rules, synthetic or mock network graphs are not displayed.
      </p>

      <div className="mt-5 flex items-center gap-3">
        <Link
          href="/procurement/contracts"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2"
        >
          Explore Live Tenders Registry
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
        <Link
          href="/entities/buyers"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
        >
          View Procuring Entities
        </Link>
      </div>
    </div>
  );
};
