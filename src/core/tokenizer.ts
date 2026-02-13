/**
 * Tokenizers for LangExtract-TS.
 *
 * Ported from Python's langextract.core.tokenizer module.
 *
 * Two tokenizer implementations:
 * - `RegexTokenizer`: Fast regex-based tokenizer for English/Latin text.
 * - `UnicodeTokenizer`: Full Unicode support via `Intl.Segmenter` for CJK,
 *   Arabic, Devanagari, Thai, and other scripts.
 *
 * @module
 */

import type {
  CharInterval,
  Token,
  TokenInterval,
  TokenType,
  TokenizedText,
} from "./types";
import { TokenizationError } from "../errors";

// ---------------------------------------------------------------------------
// Tokenizer interface
// ---------------------------------------------------------------------------

export interface Tokenizer {
  tokenize(text: string): TokenizedText;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Abbreviations that should NOT trigger sentence boundaries. */
const KNOWN_ABBREVIATIONS = new Set([
  "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "St.",
  "Jr.", "Sr.", "Inc.", "Ltd.", "Corp.", "Co.",
  "vs.", "etc.", "al.", "approx.", "dept.", "est.",
  "govt.", "e.g.", "i.e.",
]);

/** Closing punctuation that may follow sentence-ending punctuation. */
const CLOSING_PUNCTUATION = new Set([
  '"', "'", "\u201D", "\u2019", "\u00BB", ")", "]", "}",
]);

/** Sentence-ending punctuation pattern. */
const END_OF_SENTENCE_RE = /[.?!。！？\u0964]["'"'\u00BB)\]}]*$/;

// ---------------------------------------------------------------------------
// Token classification
// ---------------------------------------------------------------------------

const DIGITS_RE = /^\p{N}+$/u;
const WORD_RE = /^[\p{L}\p{M}_]+$/u;

function classifyToken(text: string): TokenType {
  if (DIGITS_RE.test(text)) return "number";
  if (WORD_RE.test(text)) return "word";
  return "punctuation";
}

// ---------------------------------------------------------------------------
// RegexTokenizer
// ---------------------------------------------------------------------------

/**
 * Fast regex-based tokenizer for English/Latin text.
 *
 * Uses Unicode-aware regex patterns to split text into words, numbers,
 * and punctuation tokens. Each token is mapped to its exact character
 * position in the source text.
 *
 * Port of Python's RegexTokenizer.
 */
export class RegexTokenizer implements Tokenizer {
  /**
   * Pattern matches:
   * - Unicode letter sequences (with marks and underscores)
   * - Digit sequences
   * - Groups of identical non-word, non-space characters
   * - Single non-word, non-space characters
   */
  private static readonly PATTERN = /[\p{L}\p{M}_]+|\p{N}+|([^\w\s])\1*|[^\w\s]/gu;

  tokenize(text: string): TokenizedText {
    const tokens: Token[] = [];
    const pattern = new RegExp(RegexTokenizer.PATTERN.source, RegexTokenizer.PATTERN.flags);
    let match: RegExpExecArray | null;
    let prevEnd = 0;

    while ((match = pattern.exec(text)) !== null) {
      const tokenText = match[0];
      const startPos = match.index;
      const endPos = startPos + tokenText.length;

      // Detect if there was a newline between the previous token and this one
      const gap = text.slice(prevEnd, startPos);
      const hasNewline = gap.includes("\n") || gap.includes("\r");

      tokens.push({
        text: tokenText,
        charInterval: { startPos, endPos },
        tokenType: classifyToken(tokenText),
        firstTokenAfterNewline: hasNewline && tokens.length > 0 ? true : undefined,
      });

      prevEnd = endPos;
    }

    return { text, tokens };
  }
}

// ---------------------------------------------------------------------------
// Script detection (for UnicodeTokenizer)
// ---------------------------------------------------------------------------

const SCRIPT_PATTERNS: Array<[string, RegExp]> = [
  ["Han", /\p{Script=Han}/u],
  ["Hiragana", /\p{Script=Hiragana}/u],
  ["Katakana", /\p{Script=Katakana}/u],
  ["Hangul", /\p{Script=Hangul}/u],
  ["Devanagari", /\p{Script=Devanagari}/u],
  ["Arabic", /\p{Script=Arabic}/u],
  ["Hebrew", /\p{Script=Hebrew}/u],
  ["Thai", /\p{Script=Thai}/u],
  ["Lao", /\p{Script=Lao}/u],
  ["Khmer", /\p{Script=Khmer}/u],
  ["Myanmar", /\p{Script=Myanmar}/u],
  ["Cyrillic", /\p{Script=Cyrillic}/u],
  ["Greek", /\p{Script=Greek}/u],
];

const CJK_SCRIPTS = new Set(["Han", "Hiragana", "Katakana", "Hangul"]);
const NON_SPACED_SCRIPTS = new Set(["Thai", "Lao", "Khmer", "Myanmar"]);

/** Script detection cache for performance. */
const scriptCache = new Map<string, string>();

function detectScript(char: string): string {
  const cached = scriptCache.get(char);
  if (cached !== undefined) return cached;

  // Fast path: ASCII
  const code = char.charCodeAt(0);
  if (code < 128) {
    const result = "Latin";
    scriptCache.set(char, result);
    return result;
  }

  for (const [script, pattern] of SCRIPT_PATTERNS) {
    if (pattern.test(char)) {
      scriptCache.set(char, script);
      return script;
    }
  }

  const result = "Latin"; // default fallback
  scriptCache.set(char, result);
  return result;
}

function isPunctuation(text: string): boolean {
  return /^\p{P}+$/u.test(text);
}

function isWhitespace(text: string): boolean {
  return /^\s+$/.test(text);
}

// ---------------------------------------------------------------------------
// UnicodeTokenizer
// ---------------------------------------------------------------------------

/**
 * Unicode-aware tokenizer using `Intl.Segmenter` for grapheme clusters.
 *
 * Handles CJK, Arabic, Devanagari, Thai, and other non-Latin scripts
 * by segmenting text into grapheme clusters and merging adjacent clusters
 * of the same script into tokens.
 *
 * Port of Python's UnicodeTokenizer.
 *
 * Requires `Intl.Segmenter` (available in Node 16+, Cloudflare Workers,
 * Deno, and Bun).
 */
export class UnicodeTokenizer implements Tokenizer {
  private segmenter: Intl.Segmenter;

  constructor(locale?: string) {
    if (typeof Intl?.Segmenter !== "function") {
      throw new TokenizationError(
        "Intl.Segmenter is not available in this runtime. Use RegexTokenizer instead.",
      );
    }
    this.segmenter = new Intl.Segmenter(locale, { granularity: "grapheme" });
  }

  tokenize(text: string): TokenizedText {
    const tokens: Token[] = [];
    const segments = this.segmenter.segment(text);

    let currentToken = "";
    let currentStart = 0;
    let currentScript: string | null = null;
    let currentIsPunct = false;
    let prevEnd = 0;
    let hasNewlineSinceLast = false;

    for (const { segment, index } of segments) {
      // Track newlines
      if (segment.includes("\n") || segment.includes("\r")) {
        hasNewlineSinceLast = true;
      }

      if (isWhitespace(segment)) {
        // Flush current token
        if (currentToken) {
          tokens.push(this.makeToken(currentToken, currentStart, currentStart + currentToken.length, hasNewlineSinceLast && tokens.length > 0));
          hasNewlineSinceLast = false;
          currentToken = "";
          currentScript = null;
        }
        prevEnd = index + segment.length;
        continue;
      }

      const segIsPunct = isPunctuation(segment);
      const segScript = segIsPunct ? "Punctuation" : detectScript(segment);

      // Decide whether to merge with current token
      let shouldBreak = false;

      if (currentToken === "") {
        // Start new token
      } else if (segIsPunct !== currentIsPunct) {
        // Switching between punctuation and non-punctuation
        shouldBreak = true;
      } else if (segIsPunct && currentIsPunct) {
        // Merge identical punctuation, break on different
        if (segment !== currentToken[currentToken.length - 1]) {
          shouldBreak = true;
        }
      } else {
        // Both non-punctuation: check script boundaries
        const isCJK = CJK_SCRIPTS.has(segScript) || NON_SPACED_SCRIPTS.has(segScript);
        const wasCJK = currentScript !== null && (CJK_SCRIPTS.has(currentScript) || NON_SPACED_SCRIPTS.has(currentScript));

        if (isCJK || wasCJK) {
          // CJK and non-spaced scripts: each grapheme is its own token
          if (segScript !== currentScript) {
            shouldBreak = true;
          } else if (isCJK) {
            // Each CJK character is a separate token
            shouldBreak = true;
          }
        } else if (segScript !== currentScript && currentScript !== null) {
          // Different Latin-like scripts
          shouldBreak = true;
        }
      }

      if (shouldBreak && currentToken) {
        tokens.push(this.makeToken(currentToken, currentStart, currentStart + currentToken.length, hasNewlineSinceLast && tokens.length > 0));
        hasNewlineSinceLast = false;
        currentToken = "";
      }

      if (currentToken === "") {
        currentStart = index;
      }
      currentToken += segment;
      currentScript = segScript;
      currentIsPunct = segIsPunct;
      prevEnd = index + segment.length;
    }

    // Flush final token
    if (currentToken) {
      tokens.push(this.makeToken(currentToken, currentStart, currentStart + currentToken.length, hasNewlineSinceLast && tokens.length > 0));
    }

    return { text, tokens };
  }

  private makeToken(
    text: string,
    startPos: number,
    endPos: number,
    firstAfterNewline: boolean,
  ): Token {
    return {
      text,
      charInterval: { startPos, endPos },
      tokenType: classifyToken(text),
      firstTokenAfterNewline: firstAfterNewline || undefined,
    };
  }
}

// ---------------------------------------------------------------------------
// Sentence boundary detection
// ---------------------------------------------------------------------------

/**
 * Find the end of the sentence starting at `startTokenIdx`.
 *
 * Returns a TokenInterval `[start, end)` where `end` is the exclusive
 * index of the last token in the sentence.
 *
 * Port of Python's `find_sentence_range()`.
 *
 * Detection rules:
 * 1. Punctuation tokens matching `[.?!]` (plus Unicode equivalents)
 *    trigger a sentence boundary, unless they're known abbreviations.
 * 2. Closing punctuation after the terminator is consumed.
 * 3. A newline followed by an uppercase token triggers a boundary.
 */
export function findSentenceEnd(
  tokens: Token[],
  startTokenIdx: number,
): number {
  if (startTokenIdx >= tokens.length) return tokens.length;

  for (let i = startTokenIdx; i < tokens.length; i++) {
    const token = tokens[i]!;

    // Check for sentence-ending punctuation
    if (token.tokenType === "punctuation" && END_OF_SENTENCE_RE.test(token.text)) {
      // Check it's not a known abbreviation
      // Look backward to form the potential abbreviation (e.g., "Dr" + ".")
      if (i > 0) {
        const prevToken = tokens[i - 1]!;
        const candidate = prevToken.text + token.text;
        if (KNOWN_ABBREVIATIONS.has(candidate)) {
          continue;
        }
      }

      // Consume trailing closing punctuation
      let end = i + 1;
      while (end < tokens.length) {
        const nextToken = tokens[end]!;
        if (CLOSING_PUNCTUATION.has(nextToken.text)) {
          end++;
        } else {
          break;
        }
      }
      return end;
    }

    // Check for newline + uppercase heuristic
    if (
      i > startTokenIdx &&
      token.firstTokenAfterNewline &&
      token.tokenType === "word" &&
      token.text.length > 0 &&
      token.text[0] === token.text[0]!.toUpperCase() &&
      token.text[0] !== token.text[0]!.toLowerCase()
    ) {
      return i; // Break BEFORE this token (it starts a new sentence)
    }
  }

  // No boundary found — return end of tokens
  return tokens.length;
}

/**
 * Iterate over sentence boundaries in a token array.
 * Yields `TokenInterval` for each sentence.
 */
export function* iterateSentences(
  tokens: Token[],
  startTokenIdx: number = 0,
): Generator<TokenInterval> {
  let current = startTokenIdx;

  while (current < tokens.length) {
    const end = findSentenceEnd(tokens, current);
    if (end <= current) {
      // Safety: advance by at least one token to prevent infinite loop
      yield { start: current, end: current + 1 };
      current = current + 1;
    } else {
      yield { start: current, end };
      current = end;
    }
  }
}
