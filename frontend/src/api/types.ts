/**
 * API Type Definitions matching docs/openapi.json
 * AI Public Procurement Auditor (EDI_SEMV)
 */

export type RiskBand = 'Low' | 'Medium' | 'High' | 'Critical';
export type ProcurementCategory = 'Goods' | 'Services' | 'Works' | string;
export type ProcurementMethod = 'open' | 'limited' | 'direct' | 'selective' | string;

export interface ScoreDriver {
  driver_id?: string;
  feature?: string;
  feature_name?: string;
  display_name?: string;
  feature_value?: number | null;
  shap_value?: number;
  magnitude: number;
  direction: 'increases_risk' | 'reduces_risk' | string;
  rank: number;
}

export interface TenderScore {
  tender_id?: string;
  score_id?: string;
  risk_score: number;
  risk_band: RiskBand;
  model_version: string;
  rules_score?: number | null;
  ml_anomaly_score?: number | null;
  timing_score?: number | null;
  forensic_score?: number | null;
  score_ml_component?: number | null;
  score_competition_component?: number | null;
  score_timing_component?: number | null;
  score_forensic_component?: number | null;
  red_flags?: string | null;
  audit_explanation?: string | null;
  scored_at: string;
}

export interface LineItem {
  item_id: string;
  description?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
  total_price?: number | null;
  classification_code?: string | null;
}

export interface Milestone {
  milestone_id: string;
  type?: string | null;
  title?: string | null;
  description?: string | null;
  due_date?: string | null;
  status?: string | null;
}

export interface TenderListItem {
  tender_id: string;
  ocid: string;
  source_tender_id: string;
  title: string;
  buyer_id?: string | null;
  buyer_name?: string | null;
  stage?: string | null;
  category?: ProcurementCategory | null;
  procurement_method?: ProcurementMethod | null;
  estimated_value?: number | null;
  number_of_tenderers?: number | null;
  date_published?: string | null;
  risk_score?: number | null;
  risk_band?: RiskBand | null;
  /** Backend contract: a "; "-joined string of flag codes, or the sentinel "NONE". Use parseRedFlags(). */
  red_flags?: string | null;
}

export interface RiskCheckItem {
  key: string;
  name: string;
  status: 'Flagged' | 'No Flag' | 'Insufficient Data';
  evidence: string;
  metric?: string | null;
}

export interface TenderDetail extends TenderListItem {
  description?: string | null;
  contract_type?: string | null;
  fiscal_year?: string | null;
  payment_mode?: string | null;
  external_reference?: string | null;
  duration_days?: number | null;
  allow_two_stage?: boolean | null;
  allow_preferential?: boolean | null;
  multi_currency?: boolean | null;
  bid_opening_date?: string | null;
  submission_method?: string | null;
  source_file?: string | null;
  created_at?: string | null;
  score?: TenderScore | null;
  drivers?: ScoreDriver[] | null;
  items?: LineItem[] | null;
  milestones?: Milestone[] | null;
  risk_checks?: RiskCheckItem[] | null;
  peer_percentile?: number | null;
  active_case_id?: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// Mirrors backend/schemas/buyer.py
export interface BuyerStats {
  total_tenders: number;
  total_estimated_value: number;
  avg_risk_score: number;
  high_risk_tenders: number;
  critical_risk_tenders: number;
}

export interface BuyerListItem {
  buyer_id: string;
  buyer_name: string;
  department_code?: string | null;
  country?: string | null;
  stats: BuyerStats;
}

export interface BuyerDetail extends BuyerListItem {
  risk_distribution: Record<string, number>;
  stage_distribution: Record<string, number>;
}

export interface OverviewKPIs {
  total_tenders: number;
  total_volume_inr?: number;
  total_estimated_value?: number;
  flagged_tenders_count: number;
  high_risk_count: number;
  critical_risk_count: number;
  avg_risk_score: number;
}

export interface RiskBandCount {
  band: RiskBand;
  count: number;
  percentage: number;
}

export interface MonthlyTrendItem {
  period?: string;
  month?: string;
  tender_count: number;
  total_value?: number;
  total_value_inr?: number;
  avg_risk_score?: number;
  mean_risk_score?: number;
}

export interface StatsOverviewResponse {
  kpis: OverviewKPIs;
  risk_distribution: RiskBandCount[];
  trends: MonthlyTrendItem[];
}

export type InvestigationStatus = 'Open' | 'Under Review' | 'Escalated' | 'Closed';
export type InvestigationPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface InvestigationNoteResponse {
  note_id: string;
  investigation_id: string;
  author_id?: string | null;
  author_name?: string | null;
  content: string;
  created_at: string;
}

export interface EvidenceResponse {
  evidence_id: string;
  investigation_id: string;
  title: string;
  evidence_type: string;
  file_url?: string | null;
  description?: string | null;
  uploaded_by?: string | null;
  uploaded_at: string;
}

export interface InvestigationResponse {
  investigation_id: string;
  tender_id: string;
  title: string;
  status: InvestigationStatus;
  priority: InvestigationPriority;
  assigned_to?: string | null;
  opened_by?: string | null;
  summary?: string | null;
  finding_summary?: string | null;
  created_at: string;
  updated_at: string;
  tender_ocid?: string | null;
  tender_title?: string | null;
  buyer_name?: string | null;
  estimated_value?: number | null;
  risk_score?: number | null;
  risk_band?: RiskBand | null;
  notes: InvestigationNoteResponse[];
  evidence: EvidenceResponse[];
}

export interface DocumentRiskCheck {
  name: string;
  status: 'Flagged' | 'No Flag' | 'Insufficient Data';
  evidence: string;
}

export interface DocumentAnalyzeResponse {
  filename: string;
  extraction_method: string;
  tesseract_available: boolean;
  blocker?: string | null;
  extracted_text_preview: string;
  extracted_fields: {
    vendor_name?: string | null;
    invoice_number?: string | null;
    invoice_date?: string | null;
    gstin?: string | null;
    pan?: string | null;
    total_amount?: number | null;
    currency?: string | null;
    line_items?: Array<{
      description?: string;
      quantity?: number | null;
      unit_price?: number | null;
      total?: number | null;
    }>;
  };
  linked_tender?: {
    tender_id: string;
    ocid: string;
    title?: string | null;
    estimated_value?: number | null;
  } | null;
  risk_checks: DocumentRiskCheck[];
}

export interface ModelDiagnosticsResponse {
  model: {
    model_type: string;
    canonical_filename: string;
    training_timestamp?: string | null;
    training_rows?: number | null;
    model_feature_count: number;
    engineered_feature_count: number;
    feature_names: string[];
    model_parameters: Record<string, any>;
    score_distribution: Record<string, any>;
    scoring_weights: Record<string, number>;
  };
  evaluation: {
    supervised_metrics_status: string;
    reason: string;
    total_auditor_labels: number;
    trainable_auditor_labels: number;
    retrain_minimum_labels: number;
    known_cases_csv_rows: number;
    stability_reference: string;
  };
  data_coverage: {
    tenders: number;
    scored_tenders: number;
    vendors: number;
    awards: number;
    linked_awards: number;
    bids: number;
    latest_pipeline_run?: {
      run_id: string;
      status: string;
      trigger_type: string;
      duration_seconds?: number | null;
      anomalies_detected?: number | null;
      started_at?: string | null;
    } | null;
  };
  feature_contributions: Array<{
    feature: string;
    feature_name: string;
    appearances: number;
    mean_magnitude: number;
    risk_increasing_count: number;
  }>;
  ocr_benchmark: {
    evaluated_count: number;
    mean_similarity?: number | null;
    min_similarity?: number | null;
    max_similarity?: number | null;
    baseline_similarity: number;
  };
  implementation_audit: Record<string, any>;
}

export interface InvestigationCreate {
  tender_id: string;
  title: string;
  priority?: InvestigationPriority;
  assigned_to?: string;
  summary?: string;
}

export interface InvestigationUpdate {
  status?: InvestigationStatus;
  priority?: InvestigationPriority;
  assigned_to?: string;
  finding_summary?: string;
  summary?: string;
}

export interface InvestigationNoteCreate {
  content: string;
  author_name?: string;
}

export interface EvidenceCreate {
  title: string;
  evidence_type: string;
  file_url?: string;
  description?: string;
}

export interface TenderScoreRequest {
  estimated_value: number;
  submission_window_days: number;
  number_of_tenderers: number;
  duration_days?: number;
  date_inversion_flag?: number;
  is_published_weekend?: number;
  category?: string;
  procurement_method?: string;
}

export interface FeatureDriverExplanation {
  feature_name: string;
  display_name: string;
  shap_value: number;
  direction: 'increases_risk' | 'reduces_risk';
  magnitude: number;
}

export interface TenderScoreResponse {
  risk_score: number;
  risk_band: RiskBand;
  rules_score: number;
  ml_anomaly_score: number;
  timing_score: number;
  forensic_score: number;
  plain_language_explanation: string;
  top_drivers: FeatureDriverExplanation[];
}

export interface TendersFilterParams {
  buyer?: string;
  buyer_id?: string;
  category?: string;
  risk_band?: RiskBand;
  stage?: string;
  date_from?: string;
  date_to?: string;
  min_value?: number;
  max_value?: number;
  search?: string;
  sort_by?: 'risk_score' | 'date_published' | 'estimated_value' | 'title';
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

export interface UserProfileResponse {
  user_id?: string | null;
  email: string;
  full_name: string;
  role: string;
  department?: string | null;
  permissions: string[];
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: UserProfileResponse;
}

export interface AuditLogItem {
  log_id: string;
  user_id?: string | null;
  user_email?: string | null;
  user_name?: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  changes?: Record<string, any> | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}

export interface NetworkNode {
  id: string;
  label: string;
  type: string;
  group?: string | null;
  degree: number;
  attributes?: Record<string, any>;
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  type: string;
  details?: Record<string, any>;
}

export interface NetworkGraphSummary {
  total_nodes: number;
  total_edges: number;
  density: number;
  connected_components: number;
}

export type NetworkMode = 'auto' | 'co_bid' | 'co_award';

export interface NetworkGraphParams {
  mode?: NetworkMode;
  min_weight?: number;
  min_projects?: number;
  max_vendors?: number;
  assam_only?: boolean;
}

export interface NetworkGraphResponse {
  status: string;
  mode?: Exclude<NetworkMode, 'auto'>;
  message: string;
  summary: NetworkGraphSummary;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
}


// --- Vendors (supplier registry from contract awards) ---
export type VendorSortBy = 'total_awards' | 'total_value' | 'last_award_date' | 'vendor_name';

export interface VendorsFilterParams {
  page?: number;
  page_size?: number;
  search?: string;
  country?: string;
  sort_by?: VendorSortBy;
  sort_order?: 'asc' | 'desc';
}

export interface VendorStats {
  total_awards: number;
  total_award_value_inr: number;
  linked_tenders: number;
  first_award_date?: string | null;
  last_award_date?: string | null;
}

export interface VendorListItem {
  vendor_id: string;
  vendor_name: string;
  raw_name: string;
  country?: string | null;
  city?: string | null;
  source: string;
  match_confidence: number;
  stats: VendorStats;
}

export interface VendorAward {
  award_id: string;
  award_reference?: string | null;
  contract_description?: string | null;
  award_date?: string | null;
  award_amount: number;
  currency: string;
  award_amount_inr?: number | null;
  tender_id?: string | null;
  tender_title?: string | null;
  match_type?: string | null;
  match_score?: number | null;
}

export interface VendorDetail extends VendorListItem {
  tax_id?: string | null;
  address?: string | null;
  awards: VendorAward[];
  awards_truncated: boolean;
}
