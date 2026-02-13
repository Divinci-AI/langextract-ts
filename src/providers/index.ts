/**
 * Provider registry for LangExtract-TS.
 *
 * Resolves model IDs to provider classes using regex pattern matching.
 * Supports lazy loading and third-party plugin registration.
 *
 * @module
 */

import type { BaseLanguageModel } from "../core/base-model";
import { ProviderNotFoundError } from "../errors";
import { GEMINI_PATTERNS, CLOUDFLARE_PATTERNS } from "./patterns";
import { GeminiLanguageModel } from "./gemini";
import { CloudflareLanguageModel } from "./cloudflare";

// Re-export providers for convenience
export { GeminiLanguageModel, type GeminiProviderConfig } from "./gemini";
export { CloudflareLanguageModel, type CloudflareProviderConfig } from "./cloudflare";

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

type ProviderFactory = () => new (config: Record<string, unknown>) => BaseLanguageModel;

interface ProviderEntry {
  patterns: RegExp[];
  factory: ProviderFactory;
  priority: number;
}

const registry: ProviderEntry[] = [];

/**
 * Register a provider with one or more regex patterns.
 *
 * Patterns are matched against model IDs. Higher priority providers
 * are checked first. Use this to add custom providers.
 *
 * @example
 * ```ts
 * import { registerProvider } from "langextract-ts";
 * registerProvider([/^my-model/], () => MyCustomProvider, 20);
 * ```
 */
export function registerProvider(
  patterns: RegExp[],
  factory: ProviderFactory,
  priority: number = 10,
): void {
  registry.push({ patterns, factory, priority });
}

/**
 * Resolve a model ID to a provider class.
 * Throws `ProviderNotFoundError` if no matching provider is found.
 */
export function resolveProvider(
  modelId: string,
): new (config: Record<string, unknown>) => BaseLanguageModel {
  const sorted = [...registry].sort((a, b) => b.priority - a.priority);
  for (const entry of sorted) {
    for (const pattern of entry.patterns) {
      if (pattern.test(modelId)) {
        return entry.factory();
      }
    }
  }
  throw new ProviderNotFoundError(modelId);
}

/**
 * Check if a provider is registered for the given model ID.
 */
export function hasProvider(modelId: string): boolean {
  return registry.some((entry) =>
    entry.patterns.some((pattern) => pattern.test(modelId)),
  );
}

/**
 * Clear all registered providers. Primarily for testing.
 */
export function clearProviders(): void {
  registry.length = 0;
}

/**
 * Reset to built-in providers only. Primarily for testing.
 */
export function resetProviders(): void {
  clearProviders();
  registerBuiltinProviders();
}

// ---------------------------------------------------------------------------
// Built-in provider registration
// ---------------------------------------------------------------------------

function registerBuiltinProviders(): void {
  // Gemini
  registerProvider(
    GEMINI_PATTERNS,
    () => GeminiLanguageModel as unknown as new (config: Record<string, unknown>) => BaseLanguageModel,
    10,
  );

  // Cloudflare Workers AI
  registerProvider(
    CLOUDFLARE_PATTERNS,
    () => CloudflareLanguageModel as unknown as new (config: Record<string, unknown>) => BaseLanguageModel,
    10,
  );
}

// Auto-register built-in providers on module load
registerBuiltinProviders();
