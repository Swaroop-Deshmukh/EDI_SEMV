'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, Info, ArrowRight, ShieldCheck } from 'lucide-react';

export default function VendorsDirectoryPage() {
  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            ENTITY REGISTRY
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">Vendor Registry & Corporate Profiles</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Auditor directory for commercial suppliers, contractors, and bidder entities.
        </p>
      </div>

      <div
        className="w-full flex flex-col items-center justify-center p-12 bg-white border border-dashed border-slate-300 rounded-xl text-center"
        role="region"
        aria-label="Vendor Registry Status"
      >
        <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-4 shadow-2xs">
          <Building2 className="w-7 h-7 text-slate-600" aria-hidden="true" />
        </div>

        <h3 className="text-base font-bold text-slate-900 tracking-tight">
          Data Not Available Yet
        </h3>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-full">
          <Info className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
          Direct Vendor Registry Integration Scheduled
        </div>

        <p className="max-w-lg text-xs text-slate-600 mt-3.5 leading-relaxed">
          The current dataset is derived directly from Assam Open Contracting Data Standard (OCDS) notices, which index procuring authorities and notice contracts. Direct corporate entity registries (including PAN, GSTIN, and MCA-21 company filings) are scheduled for subsequent integration.
        </p>

        <p className="max-w-md text-2xs text-slate-400 mt-2">
          In compliance with audit data integrity rules, synthetic or mock vendor profiles have been removed.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/procurement/contracts"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            Explore Live Tenders Registry
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/entities/buyers"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            View Live Procuring Authorities
          </Link>
        </div>
      </div>
    </div>
  );
}
