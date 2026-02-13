/**
 * Cloudflare Workers AI provider for LangExtract-TS.
 *
 * Uses the Cloudflare AI REST API via `fetch`. Zero dependencies
 * beyond the Web Fetch API.
 *
 * @module
 */

import { BaseLanguageModel } from "../core/base-model";
import type { InferOptions, ScoredOutput } from "../core/types";
import { ProviderError, ConfigurationError } from "../errors";
import { Semaphore, getEnvVar } from "../utils";

export interface CloudflareProviderConfig {
  /** Model ID. Default: "@cf/meta/llama-3.3-70b-instruct-fp8-fast". */
  modelId?: string;
  /** Cloudflare account ID. Required. */
  accountId?: string;
  /** Cloudflare API token. Required. */
  apiKey?: string;
  /** Max concurrent requests. Default: 5. */
  maxWorkers?: number;
  /** Default temperature. Default: 0.0. */
  temperature?: number;
}

const DEFAULT_CF_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const CF_API_BASE = "https://api.cloudflare.com/client/v4/accounts";

interface CloudflareAIResponse {
  result: {
    response: string;
  };
  success: boolean;
  errors: Array<{ code: number; message: string }>;
}

export class CloudflareLanguageModel extends BaseLanguageModel {
  private readonly modelId: string;
  private readonly accountId: string;
  private readonly apiKey: string;
  private readonly maxWorkers: number;
  private readonly defaultTemperature: number;

  constructor(config: CloudflareProviderConfig = {}) {
    super();
    this.modelId = config.modelId ?? DEFAULT_CF_MODEL;
    this.accountId = config.accountId ?? getEnvVar("CF_ACCOUNT_ID", "CLOUDFLARE_ACCOUNT_ID") ?? "";
    this.apiKey = config.apiKey ?? getEnvVar("CF_API_TOKEN", "CLOUDFLARE_API_TOKEN") ?? "";
    this.maxWorkers = config.maxWorkers ?? 5;
    this.defaultTemperature = config.temperature ?? 0.0;

    if (!this.accountId) {
      throw new ConfigurationError(
        "Cloudflare account ID required. Pass accountId in config or set CF_ACCOUNT_ID env var.",
      );
    }
    if (!this.apiKey) {
      throw new ConfigurationError(
        "Cloudflare API token required. Pass apiKey in config or set CF_API_TOKEN env var.",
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
    const url = `${CF_API_BASE}/${this.accountId}/ai/run/${this.modelId}`;

    const body: Record<string, unknown> = {
      messages: [
        {
          role: "system",
          content: "You are a precise information extraction assistant. Follow the given format exactly.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: options?.maxTokens ?? 4096,
      temperature: options?.temperature ?? this.defaultTemperature,
    };

    // Enable JSON mode for structured output
    if (options?.responseFormat === "json" && this.schema) {
      body.response_format = {
        type: "json_schema",
        json_schema: this.schema,
      };
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: options?.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new ProviderError("cloudflare", errorText, response.status);
    }

    const data = await response.json() as CloudflareAIResponse;

    if (!data.success || !data.result?.response) {
      const errors = data.errors.map(e => e.message).join(", ");
      throw new ProviderError(
        "cloudflare",
        `API returned unsuccessful response: ${errors || "no response"}`,
      );
    }

    return { output: data.result.response.trim(), score: 1.0 };
  }
}
