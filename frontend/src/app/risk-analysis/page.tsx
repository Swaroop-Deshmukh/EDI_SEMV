'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { TenderRiskAnalysisView } from '@/components/risk/TenderRiskAnalysisView';

function RiskAnalysisPageInner() {
  const params = useSearchParams();
  const tenderId = params.get('tender_id') || undefined;
  return <TenderRiskAnalysisView initialTenderId={tenderId} showSelector />;
}

export default function RiskAnalysisPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Risk Analysis...</div>}>
      <RiskAnalysisPageInner />
    </Suspense>
  );
}
