import { TenderListItem, TenderDetail, InvestigationResponse } from '@/api/types';
import { Contract, InvestigationCase, CaseEvidenceItem, CaseNote, CaseTimelineEvent, CaseStatus } from '@/types';

/**
 * Parse the backend's red_flags field ("A; B" string, or the "NONE" sentinel) into a list of flag codes.
 * Tolerates an array for forward compatibility.
 */
export function parseRedFlags(value: string | string[] | null | undefined): string[] {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(';') : [];
  return parts.map((f) => f.trim()).filter((f) => f && f.toUpperCase() !== 'NONE');
}

export function mapTenderToContract(t: TenderListItem | TenderDetail): Contract {
  const tenderId = String(t.tender_id || '');
  const ocid = t.ocid || t.source_tender_id || tenderId;
  const isDetail = 'description' in t;
  const detail = isDetail ? (t as TenderDetail) : null;

  return {
    id: tenderId,
    contractNumber: ocid,
    title: t.title || 'Untitled Tender Notice',
    vendorId: 'N/A',
    vendorName: 'Not linked in notice feed',
    buyerId: t.buyer_id || 'N/A',
    buyerName: t.buyer_name || 'Procuring Authority',
    department: t.buyer_name || 'Procuring Authority',
    contractValue: t.estimated_value !== null && t.estimated_value !== undefined ? Number(t.estimated_value) : 0,
    currency: 'INR',
    datePublished: t.date_published ? String(t.date_published).substring(0, 10) : 'Not Recorded',
    awardDate: t.date_published ? String(t.date_published).substring(0, 10) : 'Not Recorded',
    bidOpeningDate: detail?.bid_opening_date ? String(detail.bid_opening_date).substring(0, 10) : 'Not Recorded',
    submissionWindowDays: detail?.duration_days ?? 0,
    procurementCategory: t.category || 'Unclassified',
    procurementMethod: t.procurement_method || 'Unknown',
    status: t.stage === 'complete' ? 'Completed' : t.risk_score !== null && t.risk_score !== undefined && t.risk_score > 60 ? 'Under Audit' : 'Active',
    biddersCount: t.number_of_tenderers ?? 0,
    biddersList: [],
    riskScore: t.risk_score !== null && t.risk_score !== undefined ? Number(Number(t.risk_score).toFixed(1)) : 0,
    riskLevel: (t.risk_band ? t.risk_band.toUpperCase() : 'LOW') as any,
    relatedInvestigationId: undefined,
    relatedCaseId: undefined,
    relatedContractIds: [],
    redFlags: parseRedFlags(t.red_flags),
  };
}

export function mapInvestigationToCase(inv: InvestigationResponse): InvestigationCase {
  const invId = String(inv.investigation_id || '');
  const tenderId = String(inv.tender_id || '');

  const notes: CaseNote[] = (inv.notes || []).map((n: any) => ({
    id: String(n.note_id || ''),
    authorName: n.author_name || 'Auditor',
    authorRole: 'Audit Officer',
    timestamp: n.created_at ? new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A',
    content: n.note_text || n.content || '',
    isConfidential: false,
  }));

  const evidenceItems: CaseEvidenceItem[] = (inv.evidence || []).map((e: any) => {
    const evId = String(e.evidence_id || '');
    return {
      id: evId,
      type: e.evidence_type || e.mime_type || 'DOCUMENT',
      title: e.file_name || e.title || 'Evidence Attachment',
      referenceId: evId ? evId.substring(0, 8) : 'REF',
      addedBy: String(e.uploaded_by || 'Auditor'),
      addedAt: (e.created_at || e.uploaded_at) ? new Date(e.created_at || e.uploaded_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A',
      summary: e.description || '',
      fileUrl: e.file_path || e.file_url || undefined,
      isVerified: true,
    };
  });

  // Build timeline from creation, notes, and evidence
  const timeline: CaseTimelineEvent[] = [
    {
      id: `TL-CREATED-${invId}`,
      timestamp: inv.created_at ? new Date(inv.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A',
      title: 'Investigation Initiated',
      description: `Formal case initiated by ${inv.opened_by || 'Auditor'}.`,
      actorName: String(inv.opened_by || 'Auditor'),
      actorRole: 'Auditor',
      type: 'CREATION',
    },
  ];

  for (const n of (inv.notes || []) as any[]) {
    const noteId = String(n.note_id || '');
    const text = String(n.note_text || n.content || '');
    timeline.push({
      id: `TL-NOTE-${noteId}`,
      timestamp: n.created_at ? new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A',
      title: 'Auditor Note Attached',
      description: text ? text.substring(0, 100) : 'Note recorded.',
      actorName: String(n.author_name || 'Auditor'),
      actorRole: 'Audit Officer',
      type: 'NOTE',
    });
  }

  for (const e of (inv.evidence || []) as any[]) {
    const evId = String(e.evidence_id || '');
    const title = String(e.file_name || e.title || 'Attachment');
    timeline.push({
      id: `TL-EV-${evId}`,
      timestamp: (e.created_at || e.uploaded_at) ? new Date(e.created_at || e.uploaded_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A',
      title: `Evidence Attached: ${title}`,
      description: e.description || `Evidence record secured.`,
      actorName: String(e.uploaded_by || 'Auditor'),
      actorRole: 'Forensic Investigator',
      type: 'EVIDENCE',
    });
  }

  // Sort timeline chronologically
  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Normalize status
  let normStatus: CaseStatus = 'NEW';
  if (inv.status === 'Open') normStatus = 'NEW';
  else if (inv.status === 'Under Review' || (inv.status as string) === 'In Review') normStatus = 'UNDER_REVIEW';
  else if (inv.status === 'Escalated') normStatus = 'ESCALATED';
  else if (inv.status === 'Closed') normStatus = 'CLOSED';

  return {
    id: invId,
    caseNumber: `CASE-${(invId ? invId.substring(0, 8) : 'DOSSIER').toUpperCase()}`,
    title: inv.title || 'Untitled Case',
    primaryContractId: tenderId,
    primaryContractNumber: inv.tender_ocid || tenderId,
    vendorId: 'N/A',
    vendorName: 'Linked Tender Notice',
    buyerName: inv.buyer_name || 'Procuring Authority',
    riskScore: inv.risk_score !== null && inv.risk_score !== undefined ? Number(Number(inv.risk_score).toFixed(1)) : 0,
    priority: (inv.priority ? String(inv.priority).toUpperCase() : 'MEDIUM') as any,
    status: normStatus,
    assignedAuditorId: String(inv.assigned_to || 'Unassigned'),
    assignedAuditorName: String(inv.assigned_to || 'Assigned Audit Officer'),
    assignedAuditorRole: 'Audit Officer',
    createdAt: inv.created_at ? new Date(inv.created_at).toLocaleDateString('en-IN') : 'N/A',
    lastUpdatedAt: inv.updated_at ? new Date(inv.updated_at).toLocaleDateString('en-IN') : 'N/A',
    summary: inv.summary || 'Flagged procurement notice opened for auditor verification.',
    evidenceItems,
    notes,
    timeline,
    recommendedAction: inv.finding_summary || 'Verify tender file, milestone deliverables, and bidder records.',
    finalFindings: inv.finding_summary || undefined,
  };
}
