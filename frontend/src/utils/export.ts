/**
 * Export utilities: CSV and PDF export for procurement auditor dossiers
 */

import { jsPDF } from 'jspdf';
import { InvestigationCase } from '@/types';

export function exportToCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const sanitize = (val: any): string => {
    if (val === null || val === undefined) return '';
    const str = String(val).replace(/"/g, '""');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(sanitize).join(','),
    ...rows.map(row => row.map(sanitize).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportCaseToPdf(c: InvestigationCase): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('OFFICIAL PROCUREMENT AUDIT REPORT', 14, 13);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('DIRECTORATE OF AUDIT | ASSAM PUBLIC PROCUREMENT SYSTEM', 14, 21);

  // Case Metadata Box
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`CASE DOSSIER: ${c.caseNumber || c.id}`, 14, 38);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Title: ${c.title}`, 14, 46);
  doc.text(`Status: ${c.status} | Priority: ${c.priority} | Risk Score: ${c.riskScore}/100`, 14, 52);
  doc.text(`Tender OCID: ${c.primaryContractNumber || c.primaryContractId}`, 14, 58);
  doc.text(`Buyer / Authority: ${c.buyerName || 'Procuring Authority'}`, 14, 64);
  doc.text(`Assigned Officer: ${c.assignedAuditorName || 'Auditor'} (${c.assignedAuditorRole || 'Forensic Auditor'})`, 14, 70);
  doc.text(`Created: ${c.createdAt} | Last Updated: ${c.lastUpdatedAt}`, 14, 76);

  // Divider
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 80, 196, 80);

  // Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. EXECUTIVE SUMMARY & RISK INDICATORS', 14, 88);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const summaryLines = doc.splitTextToSize(c.summary || 'Elevated risk notice flagged by forensic anomaly detection rules.', 182);
  doc.text(summaryLines, 14, 95);

  let currentY = 95 + summaryLines.length * 5 + 4;

  // Notes Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. AUDITOR CASE NOTES', 14, currentY);
  currentY += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (!c.notes || c.notes.length === 0) {
    doc.text('No formal case notes recorded yet.', 14, currentY);
    currentY += 6;
  } else {
    for (const note of c.notes) {
      if (currentY > 260) {
        doc.addPage();
        currentY = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.text(`[${note.timestamp}] ${note.authorName} (${note.authorRole}):`, 14, currentY);
      currentY += 5;
      doc.setFont('helvetica', 'normal');
      const noteLines = doc.splitTextToSize(note.content, 180);
      doc.text(noteLines, 16, currentY);
      currentY += noteLines.length * 4.5 + 3;
    }
  }

  currentY += 3;

  // Evidence Section
  if (currentY > 250) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. EVIDENCE REPOSITORY', 14, currentY);
  currentY += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (!c.evidenceItems || c.evidenceItems.length === 0) {
    doc.text('No physical or digital forensic evidence attached yet.', 14, currentY);
    currentY += 6;
  } else {
    for (const ev of c.evidenceItems) {
      if (currentY > 265) {
        doc.addPage();
        currentY = 20;
      }
      doc.text(`• [${ev.type}] ${ev.title} (Added by ${ev.addedBy} on ${ev.addedAt})`, 14, currentY);
      currentY += 5;
    }
  }

  currentY += 6;

  // Recommended Action
  if (currentY > 240) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. RECOMMENDED ACTION & FINDINGS', 14, currentY);
  currentY += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const actionLines = doc.splitTextToSize(c.recommendedAction || 'Conduct detailed audit of procurement timeline and verify milestone deliveries.', 182);
  doc.text(actionLines, 14, currentY);
  currentY += actionLines.length * 5 + 10;

  // Sign-off section
  if (currentY > 250) {
    doc.addPage();
    currentY = 20;
  }
  doc.setDrawColor(203, 213, 225);
  doc.line(14, currentY, 196, currentY);
  currentY += 8;

  doc.setFontSize(8.5);
  doc.text('Prepared by Auditor: _________________________', 14, currentY + 6);
  doc.text('Verified by Supervisory Cell: _________________________', 110, currentY + 6);
  doc.text(`CONFIDENTIAL - FOR OFFICIAL USE ONLY | Generated on ${new Date().toISOString()}`, 14, currentY + 16);

  // Save PDF
  const filename = `${c.caseNumber || c.id}_audit_dossier.pdf`;
  doc.save(filename);
}
