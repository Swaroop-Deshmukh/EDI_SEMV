'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  FileSpreadsheet,
  Building2,
  Share2,
  Gavel,
  FileText,
  ShieldCheck,
  CheckCircle2,
  Lock,
} from 'lucide-react';

export default function NeedsAwardDataPage() {
  const affectedModules = [
    {
      name: 'Vendors Intelligence',
      href: '/entities/vendors',
      icon: Building2,
      requirement: 'Vendor Corporate Registry & PAN/GSTIN Disclosures',
      description: 'Entity disambiguation, ultimate beneficial ownership, and shell company detection.',
    },
    {
      name: 'Relationship Explorer (Network)',
      href: '/network',
      icon: Share2,
      requirement: 'Multi-Bidder Co-submission Data',
      description: 'Bipartite co-bidding graph clustering to expose rotating cartels and cover bidding patterns.',
    },
    {
      name: 'Award Contracts',
      href: '/procurement/contracts',
      icon: FileText,
      requirement: 'OCDS Section 4 Award Notices',
      description: 'Final sanction awards linking notice estimates to executed contract awards.',
    },
    {
      name: 'Bids & Tenderers Roster',
      href: '/procurement/bids',
      icon: Gavel,
      requirement: 'Complete Bidder Submissions Table',
      description: 'Losing and winning bid pricing schedules for unit price spread analysis.',
    },
    {
      name: 'Transactions & Invoices',
      href: '/procurement/transactions',
      icon: FileSpreadsheet,
      requirement: 'Treasury Disbursement & Milestone Vouchers',
      description: 'Post-award invoice tracking to detect ghost billing and milestone inflation.',
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-2xs font-mono font-bold uppercase bg-amber-200 text-amber-900 border border-amber-300">
            <Lock className="w-3 h-3" />
            Downstream Ingestion Requirement
          </span>
          <span className="text-2xs font-mono text-slate-500">OCDS Schema Phase 2-4</span>
        </div>

        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <span>Modules Requiring Post-Notice Award Disclosures</span>
        </h2>

        <p className="text-xs text-slate-700 leading-relaxed">
          The current operational dataset consists of <strong>34,232 Open Contracting Data Standard (OCDS) tender notices</strong> totaling <strong>₹1.02 Trillion</strong> in estimated sanction value across <strong>101 procuring departments</strong>. In this notice dataset, procedural anomaly scoring, submission window subversion, and Benford&apos;s Law forensic checks are fully live.
        </p>

        <p className="text-xs text-slate-700 leading-relaxed">
          However, certain advanced forensic accounting and network analysis modules rely on <strong>post-award execution records</strong> that are withheld or pending publication by the procuring authorities.
        </p>
      </div>

      {/* Grid of Missing Data Requirements */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-2xs space-y-4">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-700" />
          <span>Detailed Data Prerequisites by Module</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {affectedModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.name}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                    <Icon className="w-4 h-4 text-slate-600" />
                    <span>{mod.name}</span>
                  </div>
                  <Link
                    href={mod.href}
                    className="text-2xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
                  >
                    <span>View Shell</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>

                <div className="text-2xs font-mono font-semibold text-amber-800 bg-amber-100/60 px-2 py-0.5 rounded border border-amber-200 inline-block">
                  Missing: {mod.requirement}
                </div>

                <p className="text-xs text-slate-600">{mod.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Available Alternative Actions */}
      <div className="bg-slate-900 text-white rounded-lg p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Ready for Immediate Demonstration</span>
          </h4>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            The core audit flow — <strong>DETECT</strong> (Overview &amp; Queue) &rarr; <strong>EXPLAIN</strong> (SHAP Drivers &amp; Peer Percentile) &rarr; <strong>INVESTIGATE</strong> (Case Workspace &amp; Stepper) &rarr; <strong>DECIDE</strong> (Audit Dispositions) &rarr; <strong>LEARN</strong> (Retraining Feedback Loop) — operates with 100% fidelity on the active notice dataset.
          </p>
        </div>

        <Link
          href="/investigations/queue"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-md shadow-xs transition-colors shrink-0"
        >
          <span>Open Anomaly Queue</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
