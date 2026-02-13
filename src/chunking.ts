/**
 * Sentence-aware text chunking for LangExtract-TS.
 *
 * Ported from Python's langextract.chunking module.
 *
 * Three chunking strategies:
 * - **Strategy A**: Long sentence exceeds buffer — split at newline boundaries.
 * - **Strategy B**: Single oversized token — becomes its own chunk.
 * - **Strategy C**: Multi-sentence accumulation — aggregate sentences until full.
 *
 * Chunks are sequential and non-overlapping. Each chunk maintains exact
 * character and token interval mappings to the source document.
 *
 * @module
 */

import type {
  CharInterval,
  Token,
  TokenInterval,
  TokenizedText,
} from "./core/types";
import type { Document } from "./core/data";
import { RegexTokenizer, type Tokenizer, findSentenceEnd, iterateSentences } from "./core/tokenizer";
import { ChunkingError } from "./errors";
import { sanitizeWhitespace } from "./utils";

// ---------------------------------------------------------------------------
// TextChunk
// ---------------------------------------------------------------------------

/** A chunk of text with source-mapping metadata. */
export interface TextChunk {
  /** Token interval in the source document's token array. */
  tokenInterval: TokenInterval;
  /** Character interval in the source document's text. */
  charInterval: CharInterval;
  /** The raw chunk text (sliced from source). */
  text: string;
  /** Whitespace-sanitized version of the chunk text. */
  sanitizedText: string;
  /** Document this chunk belongs to. */
  documentId?: string;
  /** Additional context (e.g., from document). */
  context?: string;
}

// ---------------------------------------------------------------------------
// Chunk creation helper
// ---------------------------------------------------------------------------

function createChunk(
  tokens: Token[],
  tokenStart: number,
  tokenEnd: number,
  sourceText: string,
  documentId?: string,
  context?: string,
): TextChunk {
  if (tokenEnd <= tokenStart || tokenStart >= tokens.length) {
    throw new ChunkingError(
      `Invalid chunk range: [${tokenStart}, ${tokenEnd}) with ${tokens.length} tokens`,
    );
  }

  const firstToken = tokens[tokenStart]!;
  const lastToken = tokens[tokenEnd - 1]!;
  const charStart = firstToken.charInterval.startPos;
  const charEnd = lastToken.charInterval.endPos;
  const text = sourceText.slice(charStart, charEnd);

  return {
    tokenInterval: { start: tokenStart, end: tokenEnd },
    charInterval: { startPos: charStart, endPos: charEnd },
    text,
    sanitizedText: sanitizeWhitespace(text),
    documentId,
    context,
  };
}

// ---------------------------------------------------------------------------
// ChunkIterator
// ---------------------------------------------------------------------------

/**
 * Options for the chunk iterator.
 */
export interface ChunkOptions {
  /** Maximum characters per chunk. Default: 1000. */
  maxCharBuffer?: number;
  /** Tokenizer to use. Default: RegexTokenizer. */
  tokenizer?: Tokenizer;
}

/**
 * Iterate over text chunks for a single document.
 *
 * Implements three chunking strategies:
 *
 * **Strategy A** — When a sentence exceeds `maxCharBuffer`, iterate
 * token-by-token tracking newline positions as fallback break points.
 * Break at the most recent newline, or at the current position if none.
 *
 * **Strategy B** — When even a single token exceeds `maxCharBuffer`,
 * it becomes a standalone chunk to prevent infinite loops.
 *
 * **Strategy C** — Accumulate complete sentences until the next one
 * would exceed the buffer.
 */
export function* chunkDocument(
  doc: Document,
  options: ChunkOptions = {},
): Generator<TextChunk> {
  const maxCharBuffer = options.maxCharBuffer ?? 1000;
  const tokenizer = options.tokenizer ?? new RegexTokenizer();

  if (maxCharBuffer < 1) {
    throw new ChunkingError("maxCharBuffer must be >= 1");
  }

  const tokenized = tokenizer.tokenize(doc.text);
  const { tokens } = tokenized;

  if (tokens.length === 0) return;

  let currentStart = 0;
  let brokenSentence = false;

  const sentences = iterateSentences(tokens, 0);
  let sentenceResult = sentences.next();

  while (!sentenceResult.done) {
    const sentence = sentenceResult.value;

    // Calculate sentence character length
    const sentCharStart = tokens[sentence.start]!.charInterval.startPos;
    const sentCharEnd = tokens[sentence.end - 1]!.charInterval.endPos;
    const sentCharLen = sentCharEnd - sentCharStart;

    if (sentCharLen > maxCharBuffer) {
      // --- Strategy A: Long sentence — split at newline or token boundary ---
      let chunkStart = sentence.start;
      let lastNewlinePos = -1;
      let accumulatedLen = 0;

      for (let i = sentence.start; i < sentence.end; i++) {
        const token = tokens[i]!;
        const tokenLen = token.charInterval.endPos - (
          i === chunkStart
            ? token.charInterval.startPos
            : tokens[chunkStart]!.charInterval.startPos
        );

        // Track newline positions
        if (token.firstTokenAfterNewline && i > chunkStart) {
          lastNewlinePos = i;
        }

        // Check if single token exceeds buffer (Strategy B)
        const singleTokenLen = token.charInterval.endPos - token.charInterval.startPos;
        if (i === chunkStart && singleTokenLen > maxCharBuffer) {
          // Strategy B: oversized single token
          yield createChunk(tokens, i, i + 1, doc.text, doc.id, doc.context);
          chunkStart = i + 1;
          accumulatedLen = 0;
          lastNewlinePos = -1;
          continue;
        }

        // Check accumulated length
        const chunkCharLen = token.charInterval.endPos - tokens[chunkStart]!.charInterval.startPos;
        if (chunkCharLen > maxCharBuffer && i > chunkStart) {
          // Break at newline if available, otherwise at current position
          const breakAt = lastNewlinePos > chunkStart ? lastNewlinePos : i;
          yield createChunk(tokens, chunkStart, breakAt, doc.text, doc.id, doc.context);
          chunkStart = breakAt;
          lastNewlinePos = -1;
        }
      }

      // Flush remainder of the long sentence
      if (chunkStart < sentence.end) {
        yield createChunk(tokens, chunkStart, sentence.end, doc.text, doc.id, doc.context);
      }

      brokenSentence = true;
      sentenceResult = sentences.next();
      continue;
    }

    if (brokenSentence) {
      // After a broken sentence, emit the next sentence as its own chunk
      // (don't accumulate immediately after a break)
      yield createChunk(tokens, sentence.start, sentence.end, doc.text, doc.id, doc.context);
      brokenSentence = false;
      sentenceResult = sentences.next();
      continue;
    }

    // --- Strategy C: Multi-sentence accumulation ---
    let accumStart = sentence.start;
    let accumEnd = sentence.end;

    sentenceResult = sentences.next();

    while (!sentenceResult.done) {
      const nextSentence = sentenceResult.value;
      const nextCharEnd = tokens[nextSentence.end - 1]!.charInterval.endPos;
      const accumCharStart = tokens[accumStart]!.charInterval.startPos;
      const wouldBeLen = nextCharEnd - accumCharStart;

      if (wouldBeLen > maxCharBuffer) {
        break; // Next sentence would exceed buffer
      }

      // Check if next sentence itself is too long (will be handled by Strategy A)
      const nextSentCharStart = tokens[nextSentence.start]!.charInterval.startPos;
      const nextSentCharEnd = tokens[nextSentence.end - 1]!.charInterval.endPos;
      if (nextSentCharEnd - nextSentCharStart > maxCharBuffer) {
        break; // Let the long-sentence handler deal with it
      }

      accumEnd = nextSentence.end;
      sentenceResult = sentences.next();
    }

    yield createChunk(tokens, accumStart, accumEnd, doc.text, doc.id, doc.context);
  }
}

/**
 * Iterate over text chunks for multiple documents.
 */
export function* chunkDocuments(
  documents: Iterable<Document>,
  options: ChunkOptions = {},
): Generator<TextChunk> {
  for (const doc of documents) {
    yield* chunkDocument(doc, options);
  }
}
