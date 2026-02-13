/**
 * Core type definitions for LangExtract-TS.
 *
 * Uses string literal unions instead of enums for better tree-shaking
 * and TypeScript type inference.
 *
 * @module
 */

/** Output format for LLM extraction responses. */
export type FormatType = "json" | "yaml";

/** Schema constraint type for structured output. */
export type ConstraintType = "none";

/** Alignment quality between extraction text and source text. */
export type AlignmentStatus = "exact" | "greater" | "lesser" | "fuzzy";

/** Token classification. */
export type TokenType = "word" | "number" | "punctuation";

/** Schema constraint configuration. */
export interface Constraint {
  constraintType: ConstraintType;
}

export const DEFAULT_CONSTRAINT: Constraint = { constraintType: "none" };

/** Scored output from an LLM inference call. */
export interface ScoredOutput {
  score?: number;
  output?: string;
}

/** Character-level interval in source text (inclusive start, exclusive end). */
export interface CharInterval {
  startPos: number;
  endPos: number;
}

/** Token-level interval (inclusive start, exclusive end). */
export interface TokenInterval {
  start: number;
  end: number;
}

/** A single token with its position and classification. */
export interface Token {
  text: string;
  charInterval: CharInterval;
  tokenType: TokenType;
  firstTokenAfterNewline?: boolean;
}

/** Tokenized text with position-mapped tokens. */
export interface TokenizedText {
  text: string;
  tokens: Token[];
}

/** Options for LLM inference calls. */
export interface InferOptions {
  temperature?: number;
  maxTokens?: number;
  responseFormat?: "json" | "text";
  responseSchema?: Record<string, unknown>;
  signal?: AbortSignal;
}
