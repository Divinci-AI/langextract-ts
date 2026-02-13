/**
 * Custom error classes for LangExtract-TS.
 *
 * @module
 */

/** Base error for all LangExtract errors. */
export class LangExtractError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "LangExtractError";
  }
}

/** Thrown when tokenization fails. */
export class TokenizationError extends LangExtractError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TokenizationError";
  }
}

/** Thrown when chunking encounters invalid input. */
export class ChunkingError extends LangExtractError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ChunkingError";
  }
}

/** Thrown when LLM output cannot be parsed. */
export class ParseError extends LangExtractError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ParseError";
  }
}

/** Thrown when alignment between extraction and source fails. */
export class AlignmentError extends LangExtractError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AlignmentError";
  }
}

/** Thrown when an LLM provider encounters an error. */
export class ProviderError extends LangExtractError {
  public readonly statusCode?: number;
  public readonly provider: string;

  constructor(
    provider: string,
    message: string,
    statusCode?: number,
    options?: ErrorOptions,
  ) {
    super(`[${provider}] ${message}`, options);
    this.name = "ProviderError";
    this.provider = provider;
    this.statusCode = statusCode;
  }
}

/** Thrown when no provider is found for a given model ID. */
export class ProviderNotFoundError extends LangExtractError {
  public readonly modelId: string;

  constructor(modelId: string) {
    super(
      `No provider found for model ID: "${modelId}". ` +
      "Register a provider or use an explicit provider class.",
    );
    this.name = "ProviderNotFoundError";
    this.modelId = modelId;
  }
}

/** Thrown when a required configuration value is missing. */
export class ConfigurationError extends LangExtractError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ConfigurationError";
  }
}
