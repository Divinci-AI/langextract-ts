/**
 * Gemini LLM provider for LangExtract-TS.
 *
 * Uses the Gemini REST API via `fetch` by default, with optional
 * support for the `@google/genai` SDK if installed.
 *
 * @module
 */

import { BaseLanguageModel } from "../core/base-model";
import type { InferOptions, ScoredOutput } from "../core/types";
import { ProviderError, ConfigurationError } from "../errors";
import { Semaphore, getEnvVar } from "../utils";

export interface GeminiProviderConfig {
  /** Model ID. Default: "gemini-2.0-flash". */
  modelId?: string;
  /** API key. Falls back to LANGEXTRACT_API_KEY or GOOGLE_API_KEY env vars. */
  apiKey?: string;
  /** Max concurrent requests. Default: 10. */
  maxWorkers?: number;
  /** Default temperature. Default: 0.0. */
  temperature?: number;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiLanguageModel extends BaseLanguageModel {
  private readonly modelId: string;
  private readonly apiKey: string;
  private readonly maxWorkers: number;
  private readonly defaultTemperature: number;

  constructor(config: GeminiProviderConfig = {}) {
    super();
    this.modelId = config.modelId ?? DEFAULT_GEMINI_MODEL;
    this.apiKey = config.apiKey ?? getEnvVar("LANGEXTRACT_API_KEY", "GOOGLE_API_KEY") ?? "";
    this.maxWorkers = config.maxWorkers ?? 10;
    this.defaultTemperature = config.temperature ?? 0.0;

    if (!this.apiKey) {
      throw new ConfigurationError(
        "Gemini API key required. Pass apiKey in config or set LANGEXTRACT_API_KEY / GOOGLE_API_KEY env var.",
      );
    }
  }

  async *infer(
    prompts: string[],
    options?: InferOptions,
  ): AsyncGenerator<ScoredOutput[]> {
    const semaphore = new Semaphore(this.maxWorkers);
    const promises = prompts.map(async (prompt) => {
      await semaphore.acquire();
      try {
        return await this.processPrompt(prompt, options);
      } finally {
        semaphore.release();
      }
    });

    for (const promise of promises) {
      yield [await promise];
    }
  }

  private async processPrompt(
    prompt: string,
    options?: InferOptions,
  ): Promise<ScoredOutput> {
    const url = `${GEMINI_API_BASE}/${this.modelId}:generateContent?key=${this.apiKey}`;

    const generationConfig: Record<string, unknown> = {
      temperature: options?.temperature ?? this.defaultTemperature,
      maxOutputTokens: options?.maxTokens ?? 8192,
    };

    if (options?.responseFormat === "json") {
      generationConfig.responseMimeType = "application/json";
      if (this.schema) {
        generationConfig.responseSchema = this.schema;
      }
    }

    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig,
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new ProviderError("gemini", errorText, response.status);
    }

    const data = await response.json() as {
      candidates?: Array<{
        content: { parts: Array<{ text: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return { output: text, score: 1.0 };
  }
}
