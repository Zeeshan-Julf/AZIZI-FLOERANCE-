export const META_PIXEL_ID = '29159766070361419';

/**
 * Explicit allowlist of exact, lowercase production hostnames authorized to run
 * Meta Pixel tracking.
 *
 * Tracking still requires BOTH:
 * 1) VITE_META_TRACKING_ENABLED === 'true' (configured in the Netlify production build env)
 * 2) Current hostname exactly matching an entry in this allowlist
 *
 * Wildcards (e.g. '*.netlify.app'), protocols, ports, and paths are rejected.
 */
export const AUTHORIZED_PRODUCTION_HOSTNAMES: readonly string[] = [
  'florence-sharjah-ssr.netlify.app',
];

export function normalizeExactHostname(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  // Reject wildcards, protocols, paths, ports, whitespace, or malformed dots
  if (
    trimmed.includes('*') ||
    trimmed.includes('/') ||
    trimmed.includes(':') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('@') ||
    /\s/.test(trimmed) ||
    trimmed.startsWith('.') ||
    trimmed.endsWith('.') ||
    trimmed.includes('..')
  ) {
    return null;
  }
  return trimmed;
}

export function getNormalizedAllowlist(
  allowlist: readonly string[] = AUTHORIZED_PRODUCTION_HOSTNAMES
): string[] {
  if (!Array.isArray(allowlist) || allowlist.length === 0) {
    return [];
  }
  const valid: string[] = [];
  for (const entry of allowlist) {
    const normalized = normalizeExactHostname(entry);
    if (normalized && !valid.includes(normalized)) {
      valid.push(normalized);
    }
  }
  return valid;
}

export interface TrackingAuthorizationInput {
  enabled: unknown;
  hostname: unknown;
  allowlist?: readonly string[];
}

/**
 * Strict production authorization gate.
 * Tracking is authorized ONLY when BOTH:
 * 1) VITE_META_TRACKING_ENABLED === 'true'
 * 2) Current hostname exactly matches an explicitly listed production hostname
 */
export function isProductionTrackingAuthorized(
  input: TrackingAuthorizationInput
): boolean {
  if (input.enabled !== 'true') {
    return false;
  }
  const normalizedHost = normalizeExactHostname(input.hostname);
  if (!normalizedHost) {
    return false;
  }
  const normalizedAllowlist = getNormalizedAllowlist(input.allowlist);
  if (normalizedAllowlist.length === 0) {
    return false;
  }
  return normalizedAllowlist.includes(normalizedHost);
}
