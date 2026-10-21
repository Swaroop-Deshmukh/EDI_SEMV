/**
 * Domain types for AI Public Procurement Auditor Frontend
 */

export type UserRole = 'Auditor' | 'Senior Auditor' | 'Administrator';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employeeId: string;
  department: string;
  avatarUrl?: string;
  assignedCasesCount: number;
}

export const SYSTEM_USERS: User[] = [
  {
    id: 'usr-001',
    name: 'Rajesh Sharma',
    email: 'rajesh.sharma@audit.gov.in',
    role: 'Auditor',
    employeeId: 'AUD-8842',
    department: 'Directorate of Public Procurement Audits',
    assignedCasesCount: 5,
  },
  {
    id: 'usr-002',
    name: 'Dr. Sunita Deshmukh',
    email: 'sunita.deshmukh@audit.gov.in',
    role: 'Senior Auditor',
    employeeId: 'SAUD-1092',
    department: 'Central Vigilance & Forensic Cell',
    assignedCasesCount: 12,
  },
  {
    id: 'usr-003',
    name: 'Vikramaditya Rao',
    email: 'vikram.rao@gov.in',
    role: 'Administrator',
    employeeId: 'ADM-0041',
    department: 'System Security & Governance Admin',
    assignedCasesCount: 0,
  },
];

export const DEFAULT_USER: User = SYSTEM_USERS[0];

// Case and Investigation domain types
export type CaseStatus =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'EVIDENCE_COLLECTED'
  | 'SENIOR_REVIEW'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'Open'
  | 'Under Review'
  | 'Escalated'
  | 'Closed';

export type CasePriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'Critical' | 'High' | 'Medium' | 'Low';

export interface CaseEvidenceItem {
  id: string;
  type: 'CONTRACT' | 'INVOICE' | 'ML_ANALYSIS' | 'NETWORK_GRAPH' | 'AUDITOR_NOTE' | 'TENDER_NOTICE' | string;
  title: string;
  referenceId: string;
  addedBy: string;
  addedAt: string;
  summary: string;
  fileUrl?: string;
  isVerified: boolean;
}

export interface CaseNote {
  id: string;
  authorName: string;
  authorRole: string;
  timestamp: string;
  content: string;
  isConfidential: boolean;
}

export interface CaseTimelineEvent {
  id: string;
  timestamp: string;
  title: string;
  description: string;
  actorName: string;
  actorRole: string;
  type: 'CREATION' | 'EVIDENCE' | 'STATUS_CHANGE' | 'ESCALATION' | 'REVIEW' | 'NOTE' | 'REPORT';
}

export interface InvestigationCase {
  id: string;
  caseNumber: string;
  title: string;
  primaryContractId: string;
  primaryContractNumber: string;
  vendorId?: string;
  vendorName?: string;
  buyerName?: string;
  riskScore: number;
  priority: CasePriority;
  status: CaseStatus;
  assignedAuditorId?: string;
  assignedAuditorName?: string;
  assignedAuditorRole?: string;
  createdAt: string;
  lastUpdatedAt: string;
  summary: string;
  evidenceItems: CaseEvidenceItem[];
  notes: CaseNote[];
  timeline: CaseTimelineEvent[];
  recommendedAction?: string;
  finalFindings?: string;
}

// Contract domain adapter interface matching TenderListItem / TenderDetail
export interface Contract {
  id: string;
  contractNumber: string;
  title: string;
  vendorId: string;
  vendorName: string;
  buyerId: string;
  buyerName: string;
  department: string;
  contractValue: number;
  currency: string;
  datePublished: string;
  awardDate: string;
  bidOpeningDate: string;
  submissionWindowDays: number;
  procurementCategory: 'Works' | 'Goods' | 'Services' | string;
  procurementMethod: string;
  status: 'Awarded' | 'Active' | 'Under Audit' | 'Completed' | 'Terminated' | string;
  biddersCount: number;
  biddersList: { vendorId: string; vendorName: string; bidAmount: number; isWinningBid: boolean }[];
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'Low' | 'Medium' | 'High' | 'Critical';
  relatedInvestigationId?: string;
  relatedCaseId?: string;
  relatedContractIds?: string[];
  redFlags?: string[];
}
