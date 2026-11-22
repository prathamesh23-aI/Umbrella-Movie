/**
 * Client-side input sanitization and XSS prevention utilities.
 */

/**
 * Strips HTML tags, script elements, control characters, and dangerous URI schemes.
 */
export function sanitizeClientText(input: unknown, maxLength = 1000): string {
  if (typeof input !== 'string') return '';

  let cleaned = input
    // Remove control characters except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Strip HTML tags
    .replace(/<[^>]*>/g, '')
    // Strip javascript: pseudo-protocol
    .replace(/javascript\s*:/gi, '')
    // Strip data: pseudo-protocol
    .replace(/data\s*:\s*text\/html/gi, '')
    .trim();

  if (maxLength > 0 && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
  }

  return cleaned;
}

/**
 * Validates whether a given URL is a safe HTTP or HTTPS URL.
 * Rejects javascript:, data:, or vbscript: injection.
 */
export function isSafeUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/');
}
