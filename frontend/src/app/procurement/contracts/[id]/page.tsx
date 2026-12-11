'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { TenderRiskAnalysisView } from '@/components/risk/TenderRiskAnalysisView';

export default function ContractRiskDetailPage() {
  const params = useParams();
  const id = Array.isArray(params.id) ? params.id[0] : (params.id as string);
  return <TenderRiskAnalysisView initialTenderId={id} />;
}
