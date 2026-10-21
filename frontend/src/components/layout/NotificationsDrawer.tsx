'use client';

import React from 'react';
import { useTenders } from '@/api/hooks';
import { X, ShieldAlert, CheckCheck, Loader2 } from 'lucide-react';
import Link from 'next/link';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({ isOpen, onClose }) => {
  const { data: tendersData, isLoading } = useTenders(
    { risk_band: 'Critical', page_size: 5 },
    { enabled: isOpen }
  );

  if (!isOpen) return null;

  const items = tendersData?.items || [];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label="Audit Notifications">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-2xs" onClick={onClose} aria-hidden="true" />

      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Drawer Header */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Live Risk Indicator Alerts</h3>
              <p className="text-2xs text-slate-500">Notices flagged with Critical calibrated risk</p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close notifications drawer"
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-slate-600 mb-2" />
                <span className="text-xs">Checking live notices...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <CheckCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-800">No Critical Alerts</p>
                <p className="text-2xs text-slate-500 mt-1">All monitored notices are within calibrated thresholds.</p>
              </div>
            ) : (
              items.map((item) => (
                <Link
                  key={item.tender_id}
                  href={`/procurement/contracts/${item.tender_id}`}
                  onClick={onClose}
                  className="flex items-start gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors bg-red-50/30"
                >
                  <div className="p-2 bg-white rounded-md border border-red-200 shadow-2xs shrink-0 mt-0.5">
                    <ShieldAlert className="w-4 h-4 text-red-600" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xs font-semibold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                        Score {Math.round(item.risk_score || 0)}/100
                      </span>
                      <time className="text-3xs text-slate-400">
                        {item.date_published ? item.date_published.substring(0, 10) : ''}
                      </time>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 mt-1 line-clamp-1">
                      {item.title}
                    </p>
                    <p className="text-2xs text-slate-500 mt-0.5 line-clamp-1">
                      Buyer: {item.buyer_name || 'Assam Procuring Authority'}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-200 text-center">
            <Link
              href="/procurement/contracts?risk_band=Critical"
              onClick={onClose}
              className="text-xs font-semibold text-slate-900 hover:underline"
            >
              View All Critical Notices in Registry &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
