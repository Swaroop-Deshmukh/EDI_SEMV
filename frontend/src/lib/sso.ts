export const SSO_STATE_KEY = 'gov_auditor_sso_state';
export const SSO_NEXT_KEY = `${SSO_STATE_KEY}:next`;

/** Only same-site relative paths are followed after sign-in, to avoid an open redirect. */
export function safeNext(raw: string | null | undefined): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/overview';
}
