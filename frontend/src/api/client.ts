/**
 * Typed API Client for AI Public Procurement Auditor
 * Connects Next.js Frontend to FastAPI Backend Service
 */

import {
  NetworkGraphParams,
  TenderListItem,
  TenderDetail,
  PaginatedResponse,
  BuyerListItem,
  BuyerDetail,
  StatsOverviewResponse,
  InvestigationResponse,
  InvestigationCreate,
  InvestigationUpdate,
  InvestigationNoteResponse,
  InvestigationNoteCreate,
  EvidenceResponse,
  EvidenceCreate,
  TenderScoreRequest,
  TenderScoreResponse,
  TendersFilterParams,
  InvestigationStatus,
  InvestigationPriority,
  UserProfileResponse,
  TokenResponse,
  AuditLogItem,
  NetworkGraphResponse,
  VendorListItem,
  VendorDetail,
  VendorsFilterParams,
} from './types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

/** Window event dispatched when the backend rejects the stored token. AuthContext listens for it. */
export const AUTH_EXPIRED_EVENT = 'gov-auditor:auth-expired';

export class ApiError extends Error {
  code: string;
  details?: Record<string, unknown>;
  requestId?: string;
  status: number;

  constructor(status: number, message: string, code: string = 'API_ERROR', details?: Record<string, unknown>, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (typeof window !== 'undefined' && !headers.has('Authorization')) {
    const token = localStorage.getItem('gov_auditor_token');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    throw new ApiError(0, `Network error communicating with procurement API: ${errorMsg}`, 'NETWORK_ERROR');
  }

  const contentType = response.headers.get('content-type') || '';
  let data: any = null;
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    // A rejected token on any call other than login means the session is over.
    if (response.status === 401 && !endpoint.startsWith('/api/v1/auth/login') && !endpoint.startsWith('/api/v1/auth/sso') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    const errorPayload = data?.error;
    const message = errorPayload?.message || data?.detail || `Request failed with status ${response.status}`;
    const code = errorPayload?.code || `HTTP_${response.status}`;
    const details = errorPayload?.details;
    const requestId = errorPayload?.request_id || response.headers.get('x-request-id') || undefined;
    throw new ApiError(response.status, message, code, details, requestId);
  }

  return data as T;
}

function buildQuery(params: Record<string, any>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const str = searchParams.toString();
  return str ? `?${str}` : '';
}

export const apiClient = {
  // Health & Readiness
  getHealth: () => request<{ status: string; version: string; service: string }>('/health'),
  getReady: () => request<{ status: string; version: string; service: string }>('/ready'),

  // Tenders Registry
  getTenders: (params: TendersFilterParams = {}) =>
    request<PaginatedResponse<TenderListItem>>(`/api/v1/tenders${buildQuery(params)}`),

  getTender: (id: string) =>
    request<TenderDetail>(`/api/v1/tenders/${encodeURIComponent(id)}`),

  // Buyers (Procuring Entities)
  getBuyers: (params: { page?: number; page_size?: number; search?: string } = {}) =>
    request<PaginatedResponse<BuyerListItem>>(`/api/v1/buyers${buildQuery(params)}`),

  getBuyer: (id: string) =>
    request<BuyerDetail>(`/api/v1/buyers/${encodeURIComponent(id)}`),

  // Vendors
  getVendors: (params: VendorsFilterParams = {}) =>
    request<PaginatedResponse<VendorListItem>>(`/api/v1/vendors${buildQuery(params)}`),

  getVendor: (id: string) =>
    request<VendorDetail>(`/api/v1/vendors/${encodeURIComponent(id)}`),

  // System Stats Overview
  getStatsOverview: () =>
    request<StatsOverviewResponse>('/api/v1/stats/overview'),

  // Auditor Investigation Casework
  getInvestigations: (params: { page?: number; page_size?: number; status?: InvestigationStatus; priority?: InvestigationPriority; tender_id?: string } = {}) =>
    request<PaginatedResponse<InvestigationResponse>>(`/api/v1/investigations${buildQuery(params)}`),

  getInvestigation: (id: string) =>
    request<InvestigationResponse>(`/api/v1/investigations/${encodeURIComponent(id)}`),

  createInvestigation: (data: InvestigationCreate) => {
    const isUuid = (val?: string) =>
      typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    let priority: any = data.priority || 'Medium';
    if (priority === 'Critical') priority = 'Urgent';
    const payload: Record<string, any> = {
      tender_id: data.tender_id,
      title: data.title,
      priority,
      summary: data.summary,
    };
    if (data.assigned_to && isUuid(data.assigned_to)) {
      payload.assigned_to = data.assigned_to;
    }
    return request<InvestigationResponse>('/api/v1/investigations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateInvestigation: (id: string, data: InvestigationUpdate) => {
    const isUuid = (val?: string) =>
      typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    const payload: Record<string, any> = { ...data };
    if (payload.priority === 'Critical') payload.priority = 'Urgent';
    if (payload.assigned_to && !isUuid(payload.assigned_to)) {
      delete payload.assigned_to;
    }
    return request<InvestigationResponse>(`/api/v1/investigations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  addInvestigationNote: (id: string, data: InvestigationNoteCreate) =>
    request<InvestigationNoteResponse>(`/api/v1/investigations/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      body: JSON.stringify({
        note_text: (data as any).note_text || data.content,
      }),
    }),

  addInvestigationEvidence: (id: string, data: EvidenceCreate) =>
    request<EvidenceResponse>(`/api/v1/investigations/${encodeURIComponent(id)}/evidence`, {
      method: 'POST',
      body: JSON.stringify({
        file_name: (data as any).file_name || data.title,
        file_path: (data as any).file_path || data.file_url || `/uploads/${encodeURIComponent(data.title)}.pdf`,
        description: data.description,
      }),
    }),

  // Single Notice Real-Time Scoring
  scoreTender: (data: TenderScoreRequest) =>
    request<TenderScoreResponse>('/api/v1/scoring/score', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Authentication & Session
  login: (email: string, password: string, requested_role?: string) =>
    request<TokenResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, requested_role }),
    }),

  getSsoConfig: () => request<{ enabled: boolean; provider_name: string }>('/api/v1/auth/sso/config'),

  ssoAuthorize: () => request<{ authorization_url: string; state: string }>('/api/v1/auth/sso/authorize'),

  ssoCallback: (code: string, state: string) =>
    request<TokenResponse>('/api/v1/auth/sso/callback', {
      method: 'POST',
      body: JSON.stringify({ code, state }),
    }),

  getMe: () =>
    request<UserProfileResponse>('/api/v1/auth/me'),

  getRoles: () =>
    request<Array<{ role: string; description: string; permissions: string[] }>>('/api/v1/auth/roles'),

  // Security Audit Log
  getAuditLogs: (params: { page?: number; page_size?: number; user_id?: string; action?: string; entity_type?: string; entity_id?: string } = {}) =>
    request<PaginatedResponse<AuditLogItem>>(`/api/v1/audit-log${buildQuery(params)}`),

  // Auditor Dispositions & Feedback Labels
  recordDisposition: (data: { tender_id: string; disposition: string; reason: string; notes?: string }) =>
    request<any>('/api/v1/labels', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getLabels: (params: { page?: number; page_size?: number; tender_id?: string; disposition?: string } = {}) =>
    request<PaginatedResponse<any>>(`/api/v1/labels${buildQuery(params)}`),

  // Co-Bidding & Syndicates Network
  getNetworkGraph: (params: NetworkGraphParams = {}) =>
    request<NetworkGraphResponse>(`/api/v1/network${buildQuery(params)}`),

  // Model Diagnostics & Pipeline
  getModelDiagnostics: () =>
    request<any>('/api/v1/stats/model-diagnostics'),

  getPipelineRuns: (params: { page?: number; page_size?: number } = {}) =>
    request<PaginatedResponse<any>>(`/api/v1/pipeline/runs${buildQuery(params)}`),

  triggerPipelineRun: () =>
    request<any>('/api/v1/pipeline/run', {
      method: 'POST',
      body: JSON.stringify({ trigger_type: 'manual' }),
    }),

  // Document Analysis & OCR
  analyzeDocument: (payload: { filename: string; content_base64: string; tender_id?: string }) =>
    request<any>('/api/v1/documents/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDocumentSamples: (limit = 15) =>
    request<any>(`/api/v1/documents/samples?limit=${limit}`),
};

export const api = apiClient;
