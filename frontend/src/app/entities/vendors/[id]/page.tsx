'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, Info, ArrowRight } from 'lucide-react';

export default function VendorProfilePage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/entities/vendors"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Vendors Directory</span>
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-8 shadow-2xs text-center flex flex-col items-center">
        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
          <Building2 className="w-6 h-6" />
        </div>

        <h3 className="text-base font-bold text-slate-900">
          Vendor Profile Data Not Available Yet
        </h3>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium rounded-full">
          <Info className="w-3.5 h-3.5 text-amber-600" />
          Direct Corporate Profile Integration Pending
        </div>

        <p className="max-w-md text-xs text-slate-600 mt-3 leading-relaxed">
          Detailed company registry profiles, director cross-matching, and beneficial ownership trees require integration with corporate registrar databases. Currently, tender awards and risk metrics are tracked at the notice level.
        </p>

        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/procurement/contracts"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-2xs"
          >
            Search Live Tender Notices
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/entities/buyers"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs"
          >
            View Procuring Authorities
          </Link>
        </div>
      </div>
    </div>
  );
}
