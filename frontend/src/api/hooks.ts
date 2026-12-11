/**
 * TanStack React Query Hooks for AI Public Procurement Auditor
 */

import { useQuery, useMutation, useQueryClient, UseQueryOptions } from '@tanstack/react-query';
import { apiClient } from './client';
import {
  TenderListItem,
  TenderDetail,
  PaginatedResponse,
  BuyerListItem,
  BuyerDetail,
  StatsOverviewResponse,
  InvestigationResponse,
  InvestigationCreate,
  InvestigationUpdate,
  InvestigationNoteCreate,
  EvidenceCreate,
  TendersFilterParams,
  InvestigationStatus,
  InvestigationPriority,
  TenderScoreRequest,
  TenderScoreResponse,
  AuditLogItem,
  VendorListItem,
  VendorDetail,
  VendorsFilterParams,
} from './types';

// Query Keys
export const queryKeys = {
  health: ['health'] as const,
  ready: ['ready'] as const,
  tenders: (params?: TendersFilterParams) => ['tenders', params] as const,
  tender: (id: string) => ['tender', id] as const,
  buyers: (params?: { page?: number; page_size?: number; search?: string }) => ['buyers', params] as const,
  buyer: (id: string) => ['buyer', id] as const,
  vendors: (params?: VendorsFilterParams) => ['vendors', params] as const,
  vendor: (id: string) => ['vendor', id] as const,
  statsOverview: ['stats', 'overview'] as const,
  investigations: (params?: { page?: number; page_size?: number; status?: InvestigationStatus; priority?: InvestigationPriority; tender_id?: string }) => ['investigations', params] as const,
  investigation: (id: string) => ['investigation', id] as const,
  auditLogs: (params?: Record<string, any>) => ['audit-log', params] as const,
};

// --- Tenders Hooks ---
export function useTenders(params: TendersFilterParams = {}, options?: Partial<UseQueryOptions<PaginatedResponse<TenderListItem>, Error>>) {
  return useQuery({
    queryKey: queryKeys.tenders(params),
    queryFn: () => apiClient.getTenders(params),
    placeholderData: (previousData) => previousData,
    staleTime: 30000,
    ...options,
  });
}

export function useTender(id: string, options?: Partial<UseQueryOptions<TenderDetail, Error>>) {
  return useQuery({
    queryKey: queryKeys.tender(id),
    queryFn: () => apiClient.getTender(id),
    enabled: Boolean(id),
    staleTime: 60000,
    ...options,
  });
}

// --- Vendors Hooks ---
export function useVendors(params: VendorsFilterParams = {}, options?: Partial<UseQueryOptions<PaginatedResponse<VendorListItem>, Error>>) {
  return useQuery({
    queryKey: queryKeys.vendors(params),
    queryFn: () => apiClient.getVendors(params),
    placeholderData: (previousData) => previousData,
    staleTime: 60000,
    ...options,
  });
}

export function useVendor(id: string, options?: Partial<UseQueryOptions<VendorDetail, Error>>) {
  return useQuery({
    queryKey: queryKeys.vendor(id),
    queryFn: () => apiClient.getVendor(id),
    enabled: Boolean(id),
    staleTime: 60000,
    ...options,
  });
}

// --- Buyers Hooks ---
export function useBuyers(params: { page?: number; page_size?: number; search?: string } = {}, options?: Partial<UseQueryOptions<PaginatedResponse<BuyerListItem>, Error>>) {
  return useQuery({
    queryKey: queryKeys.buyers(params),
    queryFn: () => apiClient.getBuyers(params),
    placeholderData: (previousData) => previousData,
    staleTime: 60000,
    ...options,
  });
}

export function useBuyer(id: string, options?: Partial<UseQueryOptions<BuyerDetail, Error>>) {
  return useQuery({
    queryKey: queryKeys.buyer(id),
    queryFn: () => apiClient.getBuyer(id),
    enabled: Boolean(id),
    staleTime: 60000,
    ...options,
  });
}

// --- Stats Overview ---
export function useStatsOverview(options?: Partial<UseQueryOptions<StatsOverviewResponse, Error>>) {
  return useQuery({
    queryKey: queryKeys.statsOverview,
    queryFn: () => apiClient.getStatsOverview(),
    staleTime: 60000,
    ...options,
  });
}

// --- Investigations Hooks ---
export function useInvestigations(
  params: { page?: number; page_size?: number; status?: InvestigationStatus; priority?: InvestigationPriority; tender_id?: string } = {},
  options?: Partial<UseQueryOptions<PaginatedResponse<InvestigationResponse>, Error>>
) {
  return useQuery({
    queryKey: queryKeys.investigations(params),
    queryFn: () => apiClient.getInvestigations(params),
    placeholderData: (previousData) => previousData,
    staleTime: 10000,
    ...options,
  });
}

export function useInvestigation(id: string, options?: Partial<UseQueryOptions<InvestigationResponse, Error>>) {
  return useQuery({
    queryKey: queryKeys.investigation(id),
    queryFn: () => apiClient.getInvestigation(id),
    enabled: Boolean(id),
    staleTime: 10000,
    ...options,
  });
}

export function useCreateInvestigation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: InvestigationCreate) => apiClient.createInvestigation(data),
    onSuccess: (newCase) => {
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
      queryClient.setQueryData(queryKeys.investigation(newCase.investigation_id), newCase);
    },
  });
}

export function useUpdateInvestigation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: InvestigationUpdate }) => apiClient.updateInvestigation(id, data),
    onSuccess: (updatedCase) => {
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
      queryClient.setQueryData(queryKeys.investigation(updatedCase.investigation_id), updatedCase);
    },
  });
}

export function useAddInvestigationNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: InvestigationNoteCreate }) => apiClient.addInvestigationNote(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.investigation(variables.id) });
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useAddInvestigationEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: EvidenceCreate }) => apiClient.addInvestigationEvidence(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.investigation(variables.id) });
      queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });
}

export function useScoreTender() {
  return useMutation({
    mutationFn: (data: TenderScoreRequest) => apiClient.scoreTender(data),
  });
}

export function useAuditLogs(
  params: { page?: number; page_size?: number; user_id?: string; action?: string; entity_type?: string; entity_id?: string } = {},
  options?: Partial<UseQueryOptions<PaginatedResponse<AuditLogItem>, Error>>
) {
  return useQuery({
    queryKey: queryKeys.auditLogs(params),
    queryFn: () => apiClient.getAuditLogs(params),
    placeholderData: (previousData) => previousData,
    staleTime: 10000,
    ...options,
  });
}

export function useModelDiagnostics() {
  return useQuery({
    queryKey: ['stats', 'model-diagnostics'],
    queryFn: () => apiClient.getModelDiagnostics(),
    staleTime: 60000,
  });
}

export function usePipelineRuns(params: { page?: number; page_size?: number } = {}) {
  return useQuery({
    queryKey: ['pipeline', 'runs', params],
    queryFn: () => apiClient.getPipelineRuns(params),
    staleTime: 15000,
  });
}

export function useTriggerPipelineRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.triggerPipelineRun(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'runs'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDocumentSamples(limit = 15) {
  return useQuery({
    queryKey: ['documents', 'samples', limit],
    queryFn: () => apiClient.getDocumentSamples(limit),
    staleTime: 120000,
  });
}

export function useAnalyzeDocument() {
  return useMutation({
    mutationFn: (payload: { filename: string; content_base64: string; tender_id?: string }) =>
      apiClient.analyzeDocument(payload),
  });
}

