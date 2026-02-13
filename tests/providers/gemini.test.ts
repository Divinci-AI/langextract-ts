import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GeminiLanguageModel } from "../../src/providers/gemini";

describe("GeminiLanguageModel", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    // Mock fetch for all tests
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("throws if no API key is provided", () => {
    expect(() => new GeminiLanguageModel({ apiKey: "" })).toThrow(
      "Gemini API key required",
    );
  });

  it("creates with explicit API key", () => {
    const model = new GeminiLanguageModel({ apiKey: "test-key" });
    expect(model).toBeDefined();
  });

  it("infers with correct request format", async () => {
    const mockResponse = {
      candidates: [{
        content: {
          parts: [{ text: '{"extractions": []}' }],
        },
      }],
    };

    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    });

    const model = new GeminiLanguageModel({ apiKey: "test-key" });
    const results: unknown[] = [];
    for await (const batch of model.infer(["test prompt"])) {
      results.push(...batch);
    }

    expect(results).toHaveLength(1);
    expect((results[0] as { output: string }).output).toBe('{"extractions": []}');

    // Verify fetch was called with correct URL pattern
    const fetchCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(fetchCall[0]).toContain("generativelanguage.googleapis.com");
    expect(fetchCall[0]).toContain("gemini-2.0-flash");
    expect(fetchCall[0]).toContain("key=test-key");
  });

  it("sends correct request body", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
    });

    const model = new GeminiLanguageModel({
      apiKey: "test-key",
      temperature: 0.5,
    });

    for await (const _ of model.infer(["my prompt"], { maxTokens: 1024 })) {
      // consume
    }

    const fetchCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]!;
    const body = JSON.parse(fetchCall[1].body as string);
    expect(body.contents[0].parts[0].text).toBe("my prompt");
    expect(body.generationConfig.temperature).toBe(0.5);
    expect(body.generationConfig.maxOutputTokens).toBe(1024);
  });

  it("requests JSON mode when responseFormat is json", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }),
    });

    const model = new GeminiLanguageModel({ apiKey: "test-key" });
    model.applySchema({ type: "object" });

    for await (const _ of model.infer(["prompt"], { responseFormat: "json" })) {
      // consume
    }

    const body = JSON.parse((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1].body as string);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseSchema).toEqual({ type: "object" });
  });

  it("throws ProviderError on API failure", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 429,
      text: () => Promise.resolve("Rate limited"),
    });

    const model = new GeminiLanguageModel({ apiKey: "test-key" });

    await expect(async () => {
      for await (const _ of model.infer(["prompt"])) {
        // consume
      }
    }).rejects.toThrow("Rate limited");
  });

  it("handles empty response gracefully", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ candidates: [] }),
    });

    const model = new GeminiLanguageModel({ apiKey: "test-key" });
    const results: unknown[] = [];
    for await (const batch of model.infer(["prompt"])) {
      results.push(...batch);
    }

    expect((results[0] as { output: string }).output).toBe("");
  });

  it("inferBatch collects all results", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      const prompt = body.contents[0].parts[0].text as string;
      return {
        ok: true,
        json: () => Promise.resolve({
          candidates: [{ content: { parts: [{ text: `echo:${prompt}` }] } }],
        }),
      };
    });

    const model = new GeminiLanguageModel({ apiKey: "test-key" });
    const results = await model.inferBatch(["prompt1", "prompt2"]);

    expect(results).toHaveLength(2);
    expect(results[0]![0]!.output).toBe("echo:prompt1");
    expect(results[1]![0]!.output).toBe("echo:prompt2");
  });
});
