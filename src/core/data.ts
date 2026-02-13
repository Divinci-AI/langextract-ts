/**
 * Core data structures for LangExtract-TS.
 *
 * Ported from Python's langextract.core.data module.
 * Uses interfaces + factory functions instead of Python dataclasses.
 *
 * @module
 */

import { z } from "zod";
import type {
  AlignmentStatus,
  CharInterval,
  TokenInterval,
} from "./types";

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

/** A single extracted entity with source grounding. */
export interface Extraction {
  /** The class/category of this extraction (e.g., "medication", "character"). */
  extractionClass: string;
  /** The extracted text. */
  text: string;
  /** Character interval in the source document. */
  charInterval?: CharInterval;
  /** Token interval in the source document. */
  tokenInterval?: TokenInterval;
  /** Alignment quality relative to source text. */
  alignmentStatus?: AlignmentStatus;
  /** Ordering index from LLM output. */
  extractionIndex?: number;
  /** Group index for multi-group extractions. */
  groupIndex?: number;
  /** Optional description of the extraction. */
  description?: string;
  /** Key-value attributes (e.g., dosage, frequency). */
  attributes?: Record<string, string | string[] | number | boolean | null>;
}

/** An input document for extraction. */
export interface Document {
  /** Unique identifier. Auto-generated if not provided. */
  id: string;
  /** The document text. */
  text: string;
  /** Additional context to include in prompts. */
  context?: string;
}

/** A document annotated with extractions. */
export interface AnnotatedDocument {
  /** Document identifier. */
  id?: string;
  /** The original document text. */
  text?: string;
  /** Additional context. */
  context?: string;
  /** Extracted entities with source grounding. */
  extractions?: Extraction[];
}

/** A few-shot example for prompting. */
export interface ExampleData {
  /** Example input text. */
  text: string;
  /** Expected extractions for this text. */
  extractions: Extraction[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Key used in LLM output for the extractions array. */
export const EXTRACTIONS_KEY = "extractions";

/** Suffix for attribute keys in LLM output. */
export const ATTRIBUTE_SUFFIX = "_attributes";

// ---------------------------------------------------------------------------
// Factory functions
// ---------------------------------------------------------------------------

/** Create a Document with an auto-generated ID if none provided. */
export function createDocument(
  text: string,
  context?: string,
  id?: string,
): Document {
  return {
    id: id ?? crypto.randomUUID(),
    text,
    context,
  };
}

/** Create an AnnotatedDocument. */
export function createAnnotatedDocument(
  text?: string,
  extractions?: Extraction[],
  id?: string,
): AnnotatedDocument {
  return {
    id: id ?? crypto.randomUUID(),
    text,
    extractions: extractions ?? [],
  };
}

/** Create an Extraction. */
export function createExtraction(
  extractionClass: string,
  text: string,
  options?: Partial<Omit<Extraction, "extractionClass" | "text">>,
): Extraction {
  return {
    extractionClass,
    text,
    ...options,
  };
}

// ---------------------------------------------------------------------------
// Zod schemas for validation
// ---------------------------------------------------------------------------

export const CharIntervalSchema = z.object({
  startPos: z.number().int().nonnegative(),
  endPos: z.number().int().nonnegative(),
}).refine(
  (d) => d.endPos >= d.startPos,
  { message: "endPos must be >= startPos" },
);

export const TokenIntervalSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
}).refine(
  (d) => d.end >= d.start,
  { message: "end must be >= start" },
);

export const ExtractionSchema = z.object({
  extractionClass: z.string().min(1),
  text: z.string(),
  charInterval: CharIntervalSchema.optional(),
  tokenInterval: TokenIntervalSchema.optional(),
  alignmentStatus: z.enum(["exact", "greater", "lesser", "fuzzy"]).optional(),
  extractionIndex: z.number().int().optional(),
  groupIndex: z.number().int().optional(),
  description: z.string().optional(),
  attributes: z.record(
    z.union([z.string(), z.array(z.string()), z.number(), z.boolean(), z.null()]),
  ).optional(),
});

export const ExampleDataSchema = z.object({
  text: z.string().min(1),
  extractions: z.array(ExtractionSchema).min(1),
});

export const DocumentSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  context: z.string().optional(),
});

export const AnnotatedDocumentSchema = z.object({
  id: z.string().optional(),
  text: z.string().optional(),
  context: z.string().optional(),
  extractions: z.array(ExtractionSchema).optional(),
});
