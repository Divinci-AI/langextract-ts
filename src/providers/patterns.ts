/**
 * Regex patterns for matching model IDs to providers.
 *
 * @module
 */

/** Patterns that match Gemini model IDs. */
export const GEMINI_PATTERNS: RegExp[] = [
  /^gemini/i,
];

/** Patterns that match Cloudflare Workers AI model IDs. */
export const CLOUDFLARE_PATTERNS: RegExp[] = [
  /^@cf\//,
  /^cloudflare/i,
  /llama.*instruct/i,
];
