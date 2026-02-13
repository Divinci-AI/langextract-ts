/**
 * Resolver and WordAligner for LangExtract-TS.
 *
 * Two-phase alignment algorithm:
 * 1. **Exact matching** — Uses SequenceMatcher to find exact token
 *    subsequences between extraction text and source text.
 * 2. **Fuzzy matching** — Sliding window with token overlap ratio
 *    for extractions that didn't match exactly.
 *
 * Ported from Python's langextract.resolver module.
 *
 * @module
 */

import type {
  AlignmentStatus,
  CharInterval,
  Token,
  TokenInterval,
  TokenizedText,
} from "./core/types";
import type { Extraction } from "./core/data";
import { EXTRACTIONS_KEY, ATTRIBUTE_SUFFIX } from "./core/data";
import type { FormatHandler } from "./core/format-handler";
import { JsonFormatHandler } from "./core/format-handler";
import { SequenceMatcher } from "./sequence-matcher";

// ---------------------------------------------------------------------------
// Token normalization
// ---------------------------------------------------------------------------

const normalizeCache = new Map<string, string>();

function normalizeToken(token: string): string {
  const cached = normalizeCache.get(token);
  if (cached !== undefined) return cached;

  let normalized = token.toLowerCase();
  // Light plural stemming: remove trailing "s" (but not "ss")
  if (normalized.length > 3 && normalized.endsWith("s") && !normalized.endsWith("ss")) {
    normalized = normalized.slice(0, -1);
  }

  normalizeCache.set(token, normalized);
  return normalized;
}

function tokenizeWithLowercase(text: string): string[] {
  // Simple whitespace + punctuation tokenizer for alignment
  return text
    .split(/[\s]+/)
    .filter(t => t.length > 0)
    .map(t => t.toLowerCase());
}

// ---------------------------------------------------------------------------
// Extraction parsing
// ---------------------------------------------------------------------------

/** Unicode unit separator used as delimiter when concatenating extractions. */
const UNIT_SEPARATOR = "\u241F";

/**
 * Parse LLM output into ordered Extraction objects.
 */
export function parseExtractions(
  output: string,
  formatHandler: FormatHandler,
): Extraction[] {
  const parsed = formatHandler.parseOutput(output) as Record<string, unknown>;

  let rawExtractions: Record<string, unknown>[];

  if (Array.isArray(parsed)) {
    rawExtractions = parsed;
  } else if (parsed && typeof parsed === "object" && EXTRACTIONS_KEY in parsed) {
    rawExtractions = parsed[EXTRACTIONS_KEY] as Record<string, unknown>[];
  } else {
    rawExtractions = [parsed];
  }

  if (!Array.isArray(rawExtractions)) return [];

  const extractions: Extraction[] = [];

  for (let i = 0; i < rawExtractions.length; i++) {
    const raw = rawExtractions[i];
    if (!raw || typeof raw !== "object") continue;

    // Separate value keys, attribute keys, and index keys
    const indexKeys = new Set<string>();
    const attrKeys = new Set<string>();
    const valueKeys = new Set<string>();

    for (const key of Object.keys(raw)) {
      if (key.endsWith("_index")) {
        indexKeys.add(key);
      } else if (key.endsWith(ATTRIBUTE_SUFFIX)) {
        attrKeys.add(key);
      } else {
        valueKeys.add(key);
      }
    }

    // Each value key becomes an extraction
    for (const key of valueKeys) {
      const value = raw[key];
      if (typeof value !== "string" || !value) continue;

      const extraction: Extraction = {
        extractionClass: key,
        text: value,
        extractionIndex: i,
      };

      // Look for matching attributes
      const attrKey = `${key}${ATTRIBUTE_SUFFIX}`;
      if (attrKeys.has(attrKey)) {
        const attrs = raw[attrKey];
        if (attrs && typeof attrs === "object" && !Array.isArray(attrs)) {
          extraction.attributes = attrs as Record<string, string | string[] | number | boolean | null>;
        }
      }

      extractions.push(extraction);
    }
  }

  return extractions;
}

// ---------------------------------------------------------------------------
// WordAligner
// ---------------------------------------------------------------------------

export interface AlignOptions {
  /** Minimum ratio for fuzzy matching. Default: 0.75. */
  fuzzyThreshold?: number;
}

/**
 * Align extractions to their source positions using a two-phase algorithm.
 *
 * **Phase 1 — Exact matching:**
 * Concatenate all extraction texts with separators, then use
 * SequenceMatcher to find matching token subsequences in the source.
 *
 * **Phase 2 — Fuzzy matching:**
 * For unaligned extractions, slide a window across source tokens
 * and compute overlap ratios. Accept matches above the threshold.
 */
export class WordAligner {
  private readonly fuzzyThreshold: number;

  constructor(options?: AlignOptions) {
    this.fuzzyThreshold = options?.fuzzyThreshold ?? 0.75;
  }

  /**
   * Align extractions to their character positions in the source text.
   *
   * @param extractions - Extractions to align
   * @param sourceTokenized - Tokenized source text
   * @param tokenOffset - Token index offset (for chunked documents)
   * @param charOffset - Character offset (for chunked documents)
   */
  align(
    extractions: Extraction[],
    sourceTokenized: TokenizedText,
    tokenOffset: number = 0,
    charOffset: number = 0,
  ): Extraction[] {
    if (extractions.length === 0 || sourceTokenized.tokens.length === 0) {
      return extractions;
    }

    const sourceTokens = sourceTokenized.tokens.map(t => t.text.toLowerCase());
    const result = extractions.map(e => ({ ...e }));

    // Phase 1: Exact matching
    this.exactAlign(result, sourceTokens, sourceTokenized.tokens, tokenOffset, charOffset);

    // Phase 2: Fuzzy matching for unaligned extractions
    this.fuzzyAlign(result, sourceTokens, sourceTokenized.tokens, tokenOffset, charOffset);

    return result;
  }

  private exactAlign(
    extractions: Extraction[],
    sourceTokens: string[],
    sourceRawTokens: Token[],
    tokenOffset: number,
    charOffset: number,
  ): void {
    // Build concatenated extraction tokens with separator
    const extractionTokenArrays: string[][] = [];
    const concatenated: string[] = [];
    const extractionStarts: number[] = [];

    for (const ext of extractions) {
      const tokens = tokenizeWithLowercase(ext.text);
      extractionTokenArrays.push(tokens);
      extractionStarts.push(concatenated.length);
      concatenated.push(...tokens);
      concatenated.push(UNIT_SEPARATOR); // separator between extractions
    }

    // Run SequenceMatcher
    const sm = new SequenceMatcher(sourceTokens, concatenated, null, false);
    const blocks = sm.getMatchingBlocks();

    for (const [sourceIdx, concatIdx, length] of blocks) {
      if (length === 0) continue;

      // Find which extraction this match belongs to
      for (let eIdx = 0; eIdx < extractions.length; eIdx++) {
        const ext = extractions[eIdx]!;
        if (ext.alignmentStatus) continue; // Already aligned

        const eStart = extractionStarts[eIdx]!;
        const eTokens = extractionTokenArrays[eIdx]!;
        const eEnd = eStart + eTokens.length;

        // Check if this match falls within this extraction's token range
        if (concatIdx >= eStart && concatIdx < eEnd) {
          const matchStart = sourceIdx;
          const matchEnd = sourceIdx + length;

          if (length === eTokens.length) {
            ext.alignmentStatus = "exact";
          } else if (length < eTokens.length) {
            ext.alignmentStatus = "lesser";
          } else {
            ext.alignmentStatus = "greater";
          }

          ext.tokenInterval = {
            start: matchStart + tokenOffset,
            end: matchEnd + tokenOffset,
          };
          ext.charInterval = {
            startPos: sourceRawTokens[matchStart]!.charInterval.startPos + charOffset,
            endPos: sourceRawTokens[matchEnd - 1]!.charInterval.endPos + charOffset,
          };
          break;
        }
      }
    }
  }

  private fuzzyAlign(
    extractions: Extraction[],
    sourceTokens: string[],
    sourceRawTokens: Token[],
    tokenOffset: number,
    charOffset: number,
  ): void {
    for (const ext of extractions) {
      if (ext.alignmentStatus) continue; // Already aligned

      const extTokens = tokenizeWithLowercase(ext.text).map(normalizeToken);
      if (extTokens.length === 0) continue;

      const extCount = new Map<string, number>();
      for (const t of extTokens) {
        extCount.set(t, (extCount.get(t) ?? 0) + 1);
      }

      let bestRatio = 0;
      let bestStart = 0;
      let bestEnd = 0;

      const minOverlap = Math.ceil(this.fuzzyThreshold * extTokens.length);

      // Sliding window across source tokens
      for (let winStart = 0; winStart <= sourceTokens.length - extTokens.length; winStart++) {
        const winEnd = Math.min(winStart + extTokens.length + 2, sourceTokens.length);
        const winLen = winEnd - winStart;

        // Quick pre-check: count overlapping tokens using counters
        const winCount = new Map<string, number>();
        for (let i = winStart; i < winEnd; i++) {
          const t = normalizeToken(sourceTokens[i]!);
          winCount.set(t, (winCount.get(t) ?? 0) + 1);
        }

        let overlap = 0;
        for (const [t, count] of extCount) {
          overlap += Math.min(count, winCount.get(t) ?? 0);
        }

        if (overlap < minOverlap) continue;

        // Full ratio computation
        const winTokens = sourceTokens.slice(winStart, winEnd).map(normalizeToken);
        const sm = new SequenceMatcher(extTokens, winTokens, null, false);
        const ratio = sm.ratio();

        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestStart = winStart;
          bestEnd = winEnd;
        }
      }

      if (bestRatio >= this.fuzzyThreshold) {
        ext.alignmentStatus = "fuzzy";
        ext.tokenInterval = {
          start: bestStart + tokenOffset,
          end: bestEnd + tokenOffset,
        };
        ext.charInterval = {
          startPos: sourceRawTokens[bestStart]!.charInterval.startPos + charOffset,
          endPos: sourceRawTokens[bestEnd - 1]!.charInterval.endPos + charOffset,
        };
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Resolver (combines parsing + alignment)
// ---------------------------------------------------------------------------

/**
 * Resolver combines LLM output parsing with source text alignment.
 */
export class Resolver {
  private readonly formatHandler: FormatHandler;
  private readonly aligner: WordAligner;

  constructor(
    formatHandler?: FormatHandler,
    alignOptions?: AlignOptions,
  ) {
    this.formatHandler = formatHandler ?? new JsonFormatHandler();
    this.aligner = new WordAligner(alignOptions);
  }

  /**
   * Parse LLM output and align extractions to source text.
   */
  resolveAndAlign(
    output: string,
    sourceTokenized: TokenizedText,
    tokenOffset: number = 0,
    charOffset: number = 0,
  ): Extraction[] {
    const extractions = parseExtractions(output, this.formatHandler);
    return this.aligner.align(extractions, sourceTokenized, tokenOffset, charOffset);
  }

  /** Parse extractions from LLM output without alignment. */
  resolve(output: string): Extraction[] {
    return parseExtractions(output, this.formatHandler);
  }
}
