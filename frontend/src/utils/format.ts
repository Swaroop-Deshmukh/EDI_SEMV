/** Format an INR amount in crore (1 Cr = 10,000,000), Indian digit grouping. */
export function formatInrCrore(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const crore = value / 1e7;
  return `₹${crore.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })} Cr`;
}

/** Format an amount in its original currency, e.g. "USD 1,250,000". */
export function formatMoney(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  // Indian lakh/crore grouping only makes sense for INR.
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return `${currency} ${value.toLocaleString(locale, { maximumFractionDigits: 0 })}`;
}
