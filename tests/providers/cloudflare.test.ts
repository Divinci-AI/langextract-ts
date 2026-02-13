import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CloudflareLanguageModel } from "../../src/providers/cloudflare";

describe("CloudflareLanguageModel", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("throws if no account ID is provided", () => {
    expect(() => new CloudflareLanguageModel({
      accountId: "",
      apiKey: "test-key",
    })).toThrow("Cloudflare account ID required");
  });

  it("throws if no API key is provided", () => {
    expect(() => new CloudflareLanguageModel({
      accountId: "test-account",
      apiKey: "",
    })).toThrow("Cloudflare API token required");
  });

  it("creates with explicit config", () => {
    const model = new CloudflareLanguageModel({
      accountId: "test-account",
      apiKey: "test-key",
    });
    expect(model).toBeDefined();
  });

  it("infers with correct request format", async () => {
    const mockResponse: unknown = {
      result: { response: '{"extractions": []}' },
      success: true,
      errors: [],
    };

    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    const model = new CloudflareLanguageModel({
      accountId: "test-account",
      apiKey: "test-key",
    });
    const results: unknown[] = [];
    for await (const batch of model.infer(["test prompt"])) {
      results.push(...batch);
    }

    expect(results).toHaveLength(1);
    expect((results[0] as { output: string }).output).toBe('{"extractions": []}');

    // Verify fetch URL pattern
    const fetchCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(fetchCall[0]).toContain("api.cloudflare.com");
    expect(fetchCall[0]).toContain("test-account");
    expect(fetchCall[0]).toContain("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  });

  it("sends correct request body with messages format", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: { response: "ok" }, success: true, errors: [] }),
    });

    const model = new CloudflareLanguageModel({
      accountId: "acct",
      apiKey: "key",
      temperature: 0.7,
    });

    for await (const _ of model.infer(["my prompt"], { maxTokens: 2048 })) {
      // consume
    }

    const body = JSON.parse((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1].body as string);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].role).toBe("user");
    expect(body.messages[1].content).toBe("my prompt");
    expect(body.temperature).toBe(0.7);
    expect(body.max_tokens).toBe(2048);
  });

  it("includes authorization header", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: { response: "ok" }, success: true, errors: [] }),
    });

    const model = new CloudflareLanguageModel({
      accountId: "acct",
      apiKey: "my-secret-token",
    });

    for await (const _ of model.infer(["prompt"])) {
      // consume
    }

    const headers = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1].headers;
    expect(headers.Authorization).toBe("Bearer my-secret-token");
  });

  it("throws ProviderError on API failure", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve("Internal Server Error"),
    });

    const model = new CloudflareLanguageModel({
      accountId: "acct",
      apiKey: "key",
    });

    await expect(async () => {
      for await (const _ of model.infer(["prompt"])) {
        // consume
      }
    }).rejects.toThrow("Internal Server Error");
  });

  it("throws on unsuccessful API response", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        result: null,
        success: false,
        errors: [{ code: 1000, message: "Model not found" }],
      }),
    });

    const model = new CloudflareLanguageModel({
      accountId: "acct",
      apiKey: "key",
    });

    await expect(async () => {
      for await (const _ of model.infer(["prompt"])) {
        // consume
      }
    }).rejects.toThrow("Model not found");
  });

  it("uses custom model ID", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: { response: "ok" }, success: true, errors: [] }),
    });

    const model = new CloudflareLanguageModel({
      accountId: "acct",
      apiKey: "key",
      modelId: "@cf/meta/llama-3-8b-instruct",
    });

    for await (const _ of model.infer(["prompt"])) {
      // consume
    }

    const url = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![0] as string;
    expect(url).toContain("@cf/meta/llama-3-8b-instruct");
  });
});
