/**
 * LangExtract-TS — TypeScript port of Google's LangExtract.
 *
 * Structured information extraction from text using LLMs
 * with precise character-level source grounding.
 *
 * @packageDocumentation
 */

// Core types
export type {
  AlignmentStatus,
  CharInterval,
  Constraint,
  ConstraintType,
  FormatType,
  InferOptions,
  ScoredOutput,
  Token,
  TokenInterval,
  TokenType,
  TokenizedText,
} from "./core/types";
export { DEFAULT_CONSTRAINT } from "./core/types";

// Data structures
export type {
  AnnotatedDocument,
  Document,
  ExampleData,
  Extraction,
} from "./core/data";
export {
  createAnnotatedDocument,
  createDocument,
  createExtraction,
  ATTRIBUTE_SUFFIX,
  EXTRACTIONS_KEY,
  // Zod schemas
  AnnotatedDocumentSchema,
  CharIntervalSchema,
  DocumentSchema,
  ExampleDataSchema,
  ExtractionSchema,
  TokenIntervalSchema,
} from "./core/data";

// Tokenizers
export {
  RegexTokenizer,
  UnicodeTokenizer,
  findSentenceEnd,
  iterateSentences,
} from "./core/tokenizer";
export type { Tokenizer } from "./core/tokenizer";

// Chunking
export { chunkDocument, chunkDocuments } from "./chunking";
export type { ChunkOptions, TextChunk } from "./chunking";

// Sequence matcher
export { SequenceMatcher } from "./sequence-matcher";

// Resolver & alignment
export { Resolver, WordAligner, parseExtractions } from "./resolver";
export type { AlignOptions } from "./resolver";

// Prompting
export { QAPromptBuilder, ContextAwarePromptBuilder } from "./prompting";
export type { PromptTemplate } from "./prompting";

// LLM providers
export { BaseLanguageModel } from "./core/base-model";
export {
  registerProvider,
  resolveProvider,
  hasProvider,
  clearProviders,
  resetProviders,
} from "./providers/index";

// Factory
export { createModel } from "./factory";
export type { ModelConfig } from "./factory";

// Annotation pipeline
export { Annotator } from "./annotation";
export type { AnnotateOptions } from "./annotation";

// Top-level extraction
export { extract } from "./extraction";
export type { ExtractOptions } from "./extraction";

// I/O
export { encodeJsonl, decodeJsonl } from "./io";

// Serialization
export {
  annotatedDocumentToDict,
  dictToAnnotatedDocument,
  extractionToDict,
  dictToExtraction,
} from "./data-lib";

// Visualization
export { visualize } from "./visualization";
export type { VisualizeOptions } from "./visualization";

// Errors
export {
  LangExtractError,
  TokenizationError,
  ChunkingError,
  ParseError,
  AlignmentError,
  ProviderError,
  ProviderNotFoundError,
  ConfigurationError,
} from "./errors";

// Utilities
export { escapeHtml, sanitizeWhitespace, Semaphore, batched, mapConcurrent } from "./utils";

// Schema generation
export { generateSchemaFromExamples } from "./core/schema";

// Format handlers
export {
  JsonFormatHandler,
  YamlFormatHandler,
  createFormatHandler,
  cleanLlmOutput,
} from "./core/format-handler";
export type { FormatHandler } from "./core/format-handler";
