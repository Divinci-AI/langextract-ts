/**
 * Model factory for LangExtract-TS.
 *
 * Creates LLM provider instances from model IDs or explicit configuration.
 *
 * @module
 */

import { BaseLanguageModel } from "./core/base-model";
import { resolveProvider, hasProvider } from "./providers/index";
import { GeminiLanguageModel, type GeminiProviderConfig } from "./providers/gemini";
import { CloudflareLanguageModel, type CloudflareProviderConfig } from "./providers/cloudflare";
import { ProviderNotFoundError } from "./errors";

export interface ModelConfig {
  /** Model ID (e.g., "gemini-2.0-flash", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"). */
  modelId: string;
  /** API key for the provider. */
  apiKey?: string;
  /** Max concurrent requests. */
  maxWorkers?: number;
  /** Default temperature. */
  temperature?: number;
  /** Cloudflare account ID (required for Cloudflare provider). */
  accountId?: string;
}

/**
 * Create a language model from a model ID.
 *
 * Automatically resolves the appropriate provider based on the model ID
 * pattern (e.g., "gemini-*" → Gemini, "@cf/*" → Cloudflare).
 */
export function createModel(config: ModelConfig): BaseLanguageModel {
  const { modelId, apiKey, maxWorkers, temperature, accountId } = config;

  // Try built-in providers with full config support first
  if (GEMINI_PATTERNS_INLINE.some(p => p.test(modelId))) {
    return new GeminiLanguageModel({
      modelId,
      apiKey,
      maxWorkers,
      temperature,
    } satisfies GeminiProviderConfig);
  }

  if (CLOUDFLARE_PATTERNS_INLINE.some(p => p.test(modelId))) {
    return new CloudflareLanguageModel({
      modelId,
      accountId,
      apiKey,
      maxWorkers,
      temperature,
    } satisfies CloudflareProviderConfig);
  }

  // Fall back to registry (for plugins)
  if (hasProvider(modelId)) {
    const ProviderClass = resolveProvider(modelId);
    return new ProviderClass({ modelId, apiKey, maxWorkers, temperature } as Record<string, unknown>);
  }

  throw new ProviderNotFoundError(modelId);
}

// Inline patterns to avoid circular dependency with providers/index.ts
const GEMINI_PATTERNS_INLINE = [/^gemini/i];
const CLOUDFLARE_PATTERNS_INLINE = [/^@cf\//, /^cloudflare/i, /llama.*instruct/i];
