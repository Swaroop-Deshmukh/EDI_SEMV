import { CircleCheck, CircleAlert, TriangleAlert, OctagonAlert, type LucideIcon } from 'lucide-react';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

/**
 * Risk bands use the reserved status palette (good / warning / serious / critical).
 * Every use pairs the color with an icon shape and a text label, never color alone.
 */
export const RISK_META: Record<
  RiskLevel,
  { label: string; icon: LucideIcon; text: string; bg: string; ring: string; fill: string; cssVar: string }
> = {
  LOW: { label: 'Low', icon: CircleCheck, text: 'text-risk-low', bg: 'bg-risk-low/10', ring: 'ring-risk-low/30', fill: 'bg-risk-low', cssVar: '--risk-low' },
  MEDIUM: { label: 'Medium', icon: CircleAlert, text: 'text-risk-medium', bg: 'bg-risk-medium/10', ring: 'ring-risk-medium/30', fill: 'bg-risk-medium', cssVar: '--risk-medium' },
  HIGH: { label: 'High', icon: TriangleAlert, text: 'text-risk-high', bg: 'bg-risk-high/10', ring: 'ring-risk-high/40', fill: 'bg-risk-high', cssVar: '--risk-high' },
  CRITICAL: { label: 'Critical', icon: OctagonAlert, text: 'text-risk-critical', bg: 'bg-risk-critical/15', ring: 'ring-risk-critical/40', fill: 'bg-risk-critical', cssVar: '--risk-critical' },
};

export function toRiskLevel(band: string | null | undefined): RiskLevel {
  const up = (band || 'LOW').toUpperCase();
  return (up in RISK_META ? up : 'LOW') as RiskLevel;
}

/** Score cutoffs from config/pipeline.yaml (risk_bands). Keep in sync with the scorer. */
export const RISK_CUTOFFS = { critical: 75, high: 55, medium: 30 } as const;

export function levelForScore(score: number): RiskLevel {
  if (score >= RISK_CUTOFFS.critical) return 'CRITICAL';
  if (score >= RISK_CUTOFFS.high) return 'HIGH';
  if (score >= RISK_CUTOFFS.medium) return 'MEDIUM';
  return 'LOW';
}
