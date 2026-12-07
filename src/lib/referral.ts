export const REFERRAL_CODE_REGEX = /^DCOE-[A-F0-9]{6}$/;

/**
 * Extract and normalize a DCOE-XXXXXX referral code from either a raw code
 * or a pasted invite URL (e.g. "https://example.com/?ref=DCOE-AB12CD").
 */
export function extractReferralCode(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  const match = trimmed.toUpperCase().match(/DCOE-[A-F0-9]{6}/);
  if (match) {
    return match[0];
  }

  // Fallback for query-string URLs with malformed/partial ref param so validation errors stay descriptive
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?ref=')) {
      const url = trimmed.startsWith('http') ? new URL(trimmed) : new URL(`https://placeholder.local/${trimmed.replace(/^\/+/, '')}`);
      const refParam = url.searchParams.get('ref');
      if (refParam) {
        return refParam.trim().toUpperCase();
      }
    }
  } catch {
    // Ignore URL parsing error and fall back to raw uppercased string
  }

  return trimmed.toUpperCase();
}

export function isValidReferralFormat(code: string): boolean {
  return REFERRAL_CODE_REGEX.test(code.trim().toUpperCase());
}
