/**
 * Prompt builders for LangExtract-TS.
 *
 * Generates few-shot QA prompts for LLM-based extraction.
 *
 * Ported from Python's langextract.prompting module.
 *
 * @module
 */

import type { ExampleData, Extraction } from "./core/data";
import type { FormatHandler } from "./core/format-handler";
import { JsonFormatHandler } from "./core/format-handler";

// ---------------------------------------------------------------------------
// Prompt template
// ---------------------------------------------------------------------------

/**
 * Structured prompt template with few-shot examples.
 */
export interface PromptTemplate {
  /** Task description / instructions for the LLM. */
  description: string;
  /** Few-shot examples. */
  examples: ExampleData[];
}

// ---------------------------------------------------------------------------
// QA Prompt Builder
// ---------------------------------------------------------------------------

/**
 * Builds QA-style extraction prompts with few-shot examples.
 *
 * Output format:
 * ```
 * {description}
 *
 * {additionalContext}
 *
 * Examples
 * Q: {example1.text}
 * A: {formatted_extractions}
 *
 * Q: {example2.text}
 * A: {formatted_extractions}
 *
 * Q: {chunkText}
 * A:
 * ```
 */
export class QAPromptBuilder {
  private readonly template: PromptTemplate;
  private readonly formatHandler: FormatHandler;

  constructor(template: PromptTemplate, formatHandler?: FormatHandler) {
    this.template = template;
    this.formatHandler = formatHandler ?? new JsonFormatHandler();
  }

  /**
   * Build a prompt for extracting from the given text.
   */
  buildPrompt(text: string, additionalContext?: string): string {
    const parts: string[] = [];

    // Task description
    parts.push(this.template.description);

    // Additional context (e.g., document-level context)
    if (additionalContext) {
      parts.push("");
      parts.push(additionalContext);
    }

    // Few-shot examples
    if (this.template.examples.length > 0) {
      parts.push("");
      parts.push("Examples");

      for (const example of this.template.examples) {
        parts.push(`Q: ${example.text}`);
        const formatted = this.formatExampleExtractions(example.extractions);
        parts.push(`A: ${formatted}`);
        parts.push("");
      }
    }

    // The actual query
    parts.push(`Q: ${text}`);
    parts.push("A:");

    return parts.join("\n");
  }

  private formatExampleExtractions(extractions: Extraction[]): string {
    // Convert extractions to the format expected by the format handler
    const formatted = extractions.map(ext => {
      const obj: Record<string, unknown> = {
        [ext.extractionClass]: ext.text,
      };
      if (ext.attributes && Object.keys(ext.attributes).length > 0) {
        obj[`${ext.extractionClass}_attributes`] = ext.attributes;
      }
      return obj;
    });

    return this.formatHandler.formatExtractionExample(formatted);
  }
}

// ---------------------------------------------------------------------------
// Context-aware prompt builder
// ---------------------------------------------------------------------------

/**
 * Wraps a QAPromptBuilder to add cross-chunk context.
 *
 * When `contextWindowChars` is set, prepends the last N characters
 * from the previous chunk to provide coreference resolution context.
 */
export class ContextAwarePromptBuilder {
  private readonly inner: QAPromptBuilder;
  private readonly contextWindowChars: number;
  private readonly documentContexts: Map<string, string> = new Map();

  constructor(
    template: PromptTemplate,
    contextWindowChars: number,
    formatHandler?: FormatHandler,
  ) {
    this.inner = new QAPromptBuilder(template, formatHandler);
    this.contextWindowChars = contextWindowChars;
  }

  /**
   * Build a prompt with cross-chunk context from the previous chunk.
   */
  buildPrompt(
    text: string,
    documentId?: string,
    additionalContext?: string,
  ): string {
    let context = additionalContext ?? "";

    // Add previous chunk context
    if (documentId && this.contextWindowChars > 0) {
      const prevText = this.documentContexts.get(documentId);
      if (prevText) {
        const contextSlice = prevText.slice(-this.contextWindowChars);
        context = context
          ? `${context}\n\n[Previous text]: ...${contextSlice}`
          : `[Previous text]: ...${contextSlice}`;
      }
    }

    const prompt = this.inner.buildPrompt(text, context || undefined);

    // Store this chunk's text for the next call
    if (documentId) {
      this.documentContexts.set(documentId, text);
    }

    return prompt;
  }

  /** Clear stored contexts. */
  reset(): void {
    this.documentContexts.clear();
  }
}
