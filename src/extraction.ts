/**
 * Top-level extraction entry point for LangExtract-TS.
 *
 * Provides the main `extract()` function that orchestrates the full
 * pipeline from input text to annotated extractions.
 *
 * @module
 */

import type { BaseLanguageModel } from "./core/base-model";
import type { Document, AnnotatedDocument, ExampleData } from "./core/data";
import { createDocument } from "./core/data";
import type { FormatType } from "./core/types";
import type { FormatHandler } from "./core/format-handler";
import { createFormatHandler } from "./core/format-handler";
import type { Tokenizer } from "./core/tokenizer";
import { Annotator, type AnnotateOptions } from "./annotation";
import { createModel } from "./factory";

// ---------------------------------------------------------------------------
// Extract options
// ---------------------------------------------------------------------------

export interface ExtractOptions {
  /** Task description / instructions for extraction. */
  promptDescription: string;
  /** Few-shot examples. */
  examples: ExampleData[];
  /** Pre-configured model instance. Overrides modelId. */
  model?: BaseLanguageModel;
  /** Model ID for auto-configuration (e.g., "gemini-2.0-flash"). */
  modelId?: string;
  /** API key for the provider. */
  apiKey?: string;
  /** Cloudflare account ID (for Cloudflare provider). */
  accountId?: string;
  /** Max characters per chunk. Default: 1000. */
  maxCharBuffer?: number;
  /** Chunks per inference batch. Default: 10. */
  batchLength?: number;
  /** Max concurrent requests. Default: 10. */
  maxWorkers?: number;
  /** Number of extraction passes. Default: 1. */
  extractionPasses?: number;
  /** Cross-chunk context window in chars. Default: 0. */
  contextWindowChars?: number;
  /** Output format. Default: "json". */
  formatType?: FormatType;
  /** Default temperature. */
  temperature?: number;
  /** Whether to fetch URLs. Default: true. */
  fetchUrls?: boolean;
  /** Tokenizer override. */
  tokenizer?: Tokenizer;
}

// ---------------------------------------------------------------------------
// Input normalization
// ---------------------------------------------------------------------------

async function normalizeInput(
  input: string | string[] | Document[],
  fetchUrls: boolean,
): Promise<Document[]> {
  if (typeof input === "string") {
    if (fetchUrls && (input.startsWith("http://") || input.startsWith("https://"))) {
      const response = await fetch(input);
      if (!response.ok) {
        throw new Error(`Failed to fetch URL: ${response.status} ${response.statusText}`);
      }
      const text = await response.text();
      return [createDocument(text)];
    }
    return [createDocument(input)];
  }

  if (Array.isArray(input)) {
    if (input.length === 0) return [];
    if (typeof input[0] === "string") {
      return (input as string[]).map(t => createDocument(t));
    }
    return input as Document[];
  }

  throw new Error("Invalid input type for extract()");
}

// ---------------------------------------------------------------------------
// Main extract function
// ---------------------------------------------------------------------------

/**
 * Extract structured information from text using an LLM.
 *
 * This is the primary entry point for the library. It handles:
 * - Input normalization (strings, URLs, Document arrays)
 * - Model creation (from ID or explicit instance)
 * - Chunking, prompting, inference, and alignment
 * - Multi-pass extraction with merge
 *
 * @example
 * ```ts
 * import { extract } from "langextract-ts";
 *
 * const result = await extract(
 *   "The patient takes Aspirin 81mg daily.",
 *   {
 *     promptDescription: "Extract all medications with dosage.",
 *     examples: [{
 *       text: "She takes Lisinopril 10mg.",
 *       extractions: [{
 *         extractionClass: "medication",
 *         text: "Lisinopril",
 *         attributes: { dosage: "10mg" },
 *       }],
 *     }],
 *     modelId: "gemini-2.0-flash",
 *     apiKey: "your-api-key",
 *   },
 * );
 * ```
 */
export async function extract(
  input: string | string[] | Document[],
  options: ExtractOptions,
): Promise<AnnotatedDocument | AnnotatedDocument[]> {
  // Normalize input
  const documents = await normalizeInput(input, options.fetchUrls ?? true);
  if (documents.length === 0) {
    return [];
  }

  // Create model
  const model = options.model ?? createModel({
    modelId: options.modelId ?? "gemini-2.0-flash",
    apiKey: options.apiKey,
    accountId: options.accountId,
    maxWorkers: options.maxWorkers,
    temperature: options.temperature,
  });

  // Create format handler
  const formatHandler = createFormatHandler(options.formatType ?? "json");

  // Create annotator
  const annotator = new Annotator(
    model,
    {
      description: options.promptDescription,
      examples: options.examples,
    },
    formatHandler,
  );

  // Run annotation
  const results: AnnotatedDocument[] = [];
  const annotateOpts: AnnotateOptions = {
    maxCharBuffer: options.maxCharBuffer ?? 1000,
    batchLength: options.batchLength ?? 10,
    maxWorkers: options.maxWorkers ?? 10,
    extractionPasses: options.extractionPasses ?? 1,
    contextWindowChars: options.contextWindowChars ?? 0,
    tokenizer: options.tokenizer,
  };

  for await (const doc of annotator.annotateDocuments(documents, annotateOpts)) {
    results.push(doc);
  }

  return results.length === 1 ? results[0]! : results;
}
