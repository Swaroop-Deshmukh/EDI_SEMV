'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { InvestigationResponse, InvestigationStatus, InvestigationPriority } from '@/api/types';
import { mapInvestigationToCase } from '@/utils/adapters';
import { InvestigationCase, CaseStatus, CaseEvidenceItem, CaseNote } from '@/types';
import { useAuth } from './AuthContext';

interface CaseContextType {
  cases: InvestigationCase[];
  isLoading: boolean;
  error: Error | null;
  getCaseById: (id: string) => InvestigationCase | undefined;
  getCaseByContractId: (contractId: string) => InvestigationCase | undefined;
  createCase: (newCase: Partial<InvestigationCase>) => Promise<InvestigationCase>;
  updateCaseStatus: (caseId: string, status: CaseStatus, note?: string) => Promise<void>;
  addNote: (caseId: string, content: string, isConfidential?: boolean) => Promise<void>;
  addEvidence: (caseId: string, evidence: Omit<CaseEvidenceItem, 'id' | 'addedBy' | 'addedAt'>) => Promise<void>;
  refreshCases: () => void;
}

const CaseContext = createContext<CaseContextType | undefined>(undefined);

export const CaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const { currentUser, isAuthenticated } = useAuth();

  const {
    data: apiResponse,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['investigations'],
    queryFn: () => apiClient.getInvestigations({ page_size: 100 }),
    staleTime: 5000,
    // Only fetch once a verified session exists; avoids a 401 on the login screen.
    enabled: isAuthenticated,
  });

  // Map backend responses to domain cases
  const cases: InvestigationCase[] = React.useMemo(() => {
    if (!apiResponse?.items) return [];
    return apiResponse.items.map(mapInvestigationToCase);
  }, [apiResponse]);

  const getCaseById = useCallback(
    (id: string) => {
      if (!id) return undefined;
      const lower = id.toLowerCase();
      return cases.find(
        (c) =>
          c.id.toLowerCase() === lower ||
          c.caseNumber.toLowerCase() === lower ||
          c.primaryContractId.toLowerCase() === lower ||
          c.primaryContractNumber.toLowerCase() === lower
      );
    },
    [cases]
  );

  const getCaseByContractId = useCallback(
    (contractId: string) => {
      if (!contractId) return undefined;
      const lower = contractId.toLowerCase();
      return cases.find(
        (c) =>
          c.primaryContractId.toLowerCase() === lower ||
          c.primaryContractNumber.toLowerCase() === lower
      );
    },
    [cases]
  );

  // Mutations
  const createCase = async (data: Partial<InvestigationCase>): Promise<InvestigationCase> => {
    // Map status/priority
    let priority: InvestigationPriority = 'Medium';
    const pUpper = String(data.priority || '').toUpperCase();
    if (pUpper === 'CRITICAL' || pUpper === 'URGENT') {
      priority = 'Urgent';
    } else if (pUpper === 'HIGH') {
      priority = 'High';
    } else if (pUpper === 'LOW') {
      priority = 'Low';
    }

    const tenderId = data.primaryContractId || data.primaryContractNumber || 'T-UNASSIGNED';

    const res = await apiClient.createInvestigation({
      tender_id: tenderId,
      title: data.title || `Investigation regarding Notice ${tenderId}`,
      priority,
      summary: data.summary || 'Formal inquiry initiated by auditor based on detected procurement anomalies.',
    });

    // Invalidate and refetch immediately
    await queryClient.invalidateQueries({ queryKey: ['investigations'] });
    return mapInvestigationToCase(res);
  };

  const updateCaseStatus = async (caseId: string, status: CaseStatus, noteContent?: string) => {
    // Resolve true backend ID
    const targetCase = getCaseById(caseId);
    const backendId = targetCase?.id || caseId;

    let apiStatus: InvestigationStatus = 'Open';
    if (status === 'UNDER_REVIEW' || status === 'Under Review') apiStatus = 'Under Review';
    else if (status === 'ESCALATED' || status === 'Escalated' || status === 'SENIOR_REVIEW') apiStatus = 'Escalated';
    else if (status === 'CLOSED' || status === 'RESOLVED' || status === 'Closed') apiStatus = 'Closed';

    await apiClient.updateInvestigation(backendId, {
      status: apiStatus,
      finding_summary: noteContent || `Status transitioned to ${apiStatus} by ${currentUser.name}.`,
    });

    if (noteContent) {
      try {
        await apiClient.addInvestigationNote(backendId, {
          content: noteContent,
          author_name: currentUser.name,
        });
      } catch (err) {
        console.warn('Note attachment alongside status change omitted:', err);
      }
    }

    await queryClient.invalidateQueries({ queryKey: ['investigations'] });
    await queryClient.invalidateQueries({ queryKey: ['investigation', backendId] });
  };

  const addNote = async (caseId: string, content: string) => {
    const targetCase = getCaseById(caseId);
    const backendId = targetCase?.id || caseId;

    await apiClient.addInvestigationNote(backendId, {
      content,
      author_name: currentUser.name,
    });

    await queryClient.invalidateQueries({ queryKey: ['investigations'] });
    await queryClient.invalidateQueries({ queryKey: ['investigation', backendId] });
  };

  const addEvidence = async (caseId: string, evidence: Omit<CaseEvidenceItem, 'id' | 'addedBy' | 'addedAt'>) => {
    const targetCase = getCaseById(caseId);
    const backendId = targetCase?.id || caseId;

    await apiClient.addInvestigationEvidence(backendId, {
      title: evidence.title,
      evidence_type: evidence.type,
      description: evidence.summary,
      file_url: evidence.fileUrl,
    });

    await queryClient.invalidateQueries({ queryKey: ['investigations'] });
    await queryClient.invalidateQueries({ queryKey: ['investigation', backendId] });
  };

  return (
    <CaseContext.Provider
      value={{
        cases,
        isLoading,
        error: error as Error | null,
        getCaseById,
        getCaseByContractId,
        createCase,
        updateCaseStatus,
        addNote,
        addEvidence,
        refreshCases: () => refetch(),
      }}
    >
      {children}
    </CaseContext.Provider>
  );
};

export const useCases = () => {
  const context = useContext(CaseContext);
  if (!context) {
    throw new Error('useCases must be used within a CaseProvider');
  }
  return context;
};
