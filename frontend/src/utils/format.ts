/** Format an INR amount in crore (1 Cr = 10,000,000), Indian digit grouping. */
export function formatInrCrore(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const crore = value / 1e7;
  return `₹${crore.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })} Cr`;
}

/** Format an INR amount in lakh (1 L = 100,000). */
export function formatInrLakh(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const lakh = value / 1e5;
  return `₹${lakh.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })} L`;
}

/** Format an amount in its original currency, e.g. "USD 1,250,000". */
export function formatMoney(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return `${currency} ${value.toLocaleString(locale, { maximumFractionDigits: 0 })}`;
}

/** Consistent 1-decimal risk score formatting; never displays missing scores as 0. */
export function formatRiskScore(score: number | null | undefined): string {
  if (score === null || score === undefined || Number.isNaN(score)) return 'Not Scored';
  return `${Number(score).toFixed(1)}/100`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-IN');
}
