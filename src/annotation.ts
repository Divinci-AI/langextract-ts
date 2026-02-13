/**
 * Annotation pipeline orchestrator for LangExtract-TS.
 *
 * Ties together chunking, prompting, LLM inference, and alignment
 * into a streaming pipeline that yields AnnotatedDocuments.
 *
 * Ported from Python's langextract.annotation module.
 *
 * @module
 */

import type { BaseLanguageModel } from "./core/base-model";
import type { TokenizedText } from "./core/types";
import type { Document, AnnotatedDocument, Extraction } from "./core/data";
import { createAnnotatedDocument } from "./core/data";
import type { FormatHandler } from "./core/format-handler";
import { JsonFormatHandler } from "./core/format-handler";
import { RegexTokenizer, type Tokenizer } from "./core/tokenizer";
import { chunkDocuments, type TextChunk } from "./chunking";
import { Resolver, type AlignOptions } from "./resolver";
import type { PromptTemplate } from "./prompting";
import { QAPromptBuilder, ContextAwarePromptBuilder } from "./prompting";
import { batched } from "./utils";

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface AnnotateOptions {
  /** Maximum characters per chunk. Default: 1000. */
  maxCharBuffer?: number;
  /** Number of chunks per inference batch. Default: 10. */
  batchLength?: number;
  /** Number of sequential extraction passes. Default: 1. */
  extractionPasses?: number;
  /** Max concurrent inference requests. Default: 10. */
  maxWorkers?: number;
  /** Cross-chunk context window in characters. Default: 0 (disabled). */
  contextWindowChars?: number;
  /** Tokenizer to use. Default: RegexTokenizer. */
  tokenizer?: Tokenizer;
  /** Alignment options. */
  alignOptions?: AlignOptions;
}

// ---------------------------------------------------------------------------
// Annotator
// ---------------------------------------------------------------------------

/**
 * Pipeline orchestrator that coordinates chunking, prompting,
 * LLM inference, and alignment into a streaming extraction pipeline.
 */
export class Annotator {
  private readonly model: BaseLanguageModel;
  private readonly template: PromptTemplate;
  private readonly formatHandler: FormatHandler;

  constructor(
    model: BaseLanguageModel,
    template: PromptTemplate,
    formatHandler?: FormatHandler,
  ) {
    this.model = model;
    this.template = template;
    this.formatHandler = formatHandler ?? new JsonFormatHandler();
  }

  /**
   * Annotate documents with extractions.
   *
   * Yields AnnotatedDocuments as they complete. For multi-pass extraction,
   * all documents are processed multiple times and results are merged.
   */
  async *annotateDocuments(
    documents: Iterable<Document>,
    options: AnnotateOptions = {},
  ): AsyncGenerator<AnnotatedDocument> {
    const passes = options.extractionPasses ?? 1;

    if (passes <= 1) {
      yield* this.singlePass(documents, options);
    } else {
      yield* this.multiPass(documents, options, passes);
    }
  }

  private async *singlePass(
    documents: Iterable<Document>,
    options: AnnotateOptions,
  ): AsyncGenerator<AnnotatedDocument> {
    const tokenizer = options.tokenizer ?? new RegexTokenizer();
    const resolver = new Resolver(this.formatHandler, options.alignOptions);
    const batchLength = options.batchLength ?? 10;
    const contextWindowChars = options.contextWindowChars ?? 0;

    // Create prompt builder
    const promptBuilder = contextWindowChars > 0
      ? new ContextAwarePromptBuilder(this.template, contextWindowChars, this.formatHandler)
      : new QAPromptBuilder(this.template, this.formatHandler);

    // Track per-document state
    const docTexts = new Map<string, string>();
    const docTokenized = new Map<string, TokenizedText>();
    const docExtractions = new Map<string, Extraction[]>();
    const docOrder: string[] = [];

    // Chunk documents
    const chunks = [...chunkDocuments(documents, {
      maxCharBuffer: options.maxCharBuffer,
      tokenizer,
    })];

    // Ensure we have tokenized text for each document
    for (const chunk of chunks) {
      const docId = chunk.documentId ?? "unknown";
      if (!docTexts.has(docId)) {
        docTexts.set(docId, "");
        docExtractions.set(docId, []);
        docOrder.push(docId);
      }
    }

    // Re-tokenize full documents for alignment
    for (const doc of documents) {
      if (!docTokenized.has(doc.id)) {
        docTokenized.set(doc.id, tokenizer.tokenize(doc.text));
        docTexts.set(doc.id, doc.text);
      }
    }

    // Process chunks in batches
    for (const batch of batched(chunks, batchLength)) {
      // Build prompts
      const prompts = batch.map(chunk => {
        if (promptBuilder instanceof ContextAwarePromptBuilder) {
          return promptBuilder.buildPrompt(
            chunk.sanitizedText,
            chunk.documentId,
            chunk.context,
          );
        }
        return (promptBuilder as QAPromptBuilder).buildPrompt(
          chunk.sanitizedText,
          chunk.context,
        );
      });

      // Run inference
      const outputs = await this.model.inferBatch(prompts);

      // Resolve and align
      for (let i = 0; i < batch.length; i++) {
        const chunk = batch[i]!;
        const output = outputs[i]?.[0]?.output;
        if (!output) continue;

        const docId = chunk.documentId ?? "unknown";
        const tokenized = docTokenized.get(docId);

        let extractions: Extraction[];
        if (tokenized) {
          extractions = resolver.resolveAndAlign(
            output,
            tokenized,
            chunk.tokenInterval.start,
            chunk.charInterval.startPos,
          );
        } else {
          extractions = resolver.resolve(output);
        }

        const existing = docExtractions.get(docId) ?? [];
        existing.push(...extractions);
        docExtractions.set(docId, existing);
      }
    }

    // Yield completed documents
    for (const docId of docOrder) {
      yield createAnnotatedDocument(
        docTexts.get(docId),
        docExtractions.get(docId),
        docId,
      );
    }
  }

  private async *multiPass(
    documents: Iterable<Document>,
    options: AnnotateOptions,
    passes: number,
  ): AsyncGenerator<AnnotatedDocument> {
    // Materialize documents for re-iteration
    const docs = [...documents];

    // Collect extractions from all passes
    const allExtractions = new Map<string, Extraction[]>();
    const docTexts = new Map<string, string>();

    for (const doc of docs) {
      allExtractions.set(doc.id, []);
      docTexts.set(doc.id, doc.text);
    }

    for (let pass = 0; pass < passes; pass++) {
      for await (const annotated of this.singlePass(docs, options)) {
        const docId = annotated.id ?? "";
        const existing = allExtractions.get(docId) ?? [];

        if (annotated.extractions) {
          if (pass === 0) {
            existing.push(...annotated.extractions);
          } else {
            // First-pass-wins: only add non-overlapping extractions
            for (const newExt of annotated.extractions) {
              if (!newExt.charInterval) {
                existing.push(newExt);
                continue;
              }
              const overlaps = existing.some(e =>
                e.charInterval &&
                newExt.charInterval &&
                e.charInterval.startPos < newExt.charInterval.endPos &&
                newExt.charInterval.startPos < e.charInterval.endPos,
              );
              if (!overlaps) {
                existing.push(newExt);
              }
            }
          }
          allExtractions.set(docId, existing);
        }
      }
    }

    // Yield merged results
    for (const doc of docs) {
      yield createAnnotatedDocument(
        docTexts.get(doc.id),
        allExtractions.get(doc.id),
        doc.id,
      );
    }
  }
}
