import React from 'react';
import { RISK_META, RiskLevel, toRiskLevel } from '@/lib/risk';

interface RiskBadgeProps {
  score?: number | null;
  level: RiskLevel | string;
  showScore?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

/** Risk band chip: status color + band icon + label (+ 1-decimal score). Never color alone. */
export const RiskBadge: React.FC<RiskBadgeProps> = ({ score, level, showScore = true, size = 'md' }) => {
  const key = toRiskLevel(level);
  const meta = RISK_META[key];
  const Icon = meta.icon;

  const sizeStyles = {
    sm: 'text-3xs px-1.5 py-0.5 gap-1',
    md: 'text-2xs px-2 py-1 gap-1.5',
    lg: 'text-xs px-3 py-1.5 gap-1.5',
  }[size];
  const iconSize = size === 'lg' ? 'h-3.5 w-3.5' : 'h-3 w-3';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded font-semibold tracking-wide ring-1 ring-inset ${meta.bg} ${meta.text} ${meta.ring} ${sizeStyles}`}
    >
      <Icon className={`${iconSize} shrink-0`} aria-hidden="true" />
      <span>{key}</span>
      {showScore && score !== undefined && score !== null && !Number.isNaN(score) && (
        <span className="font-mono font-bold opacity-90">({Number(score).toFixed(1)}/100)</span>
      )}
    </span>
  );
};
