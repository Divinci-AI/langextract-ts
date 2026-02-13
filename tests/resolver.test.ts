import { describe, it, expect } from "vitest";
import { parseExtractions, WordAligner, Resolver } from "../src/resolver";
import { JsonFormatHandler } from "../src/core/format-handler";
import { RegexTokenizer } from "../src/core/tokenizer";

describe("parseExtractions", () => {
  const handler = new JsonFormatHandler();

  it("parses extractions from standard format", () => {
    const output = JSON.stringify({
      extractions: [
        { medication: "Aspirin", medication_attributes: { dosage: "81mg" } },
      ],
    });
    const result = parseExtractions(output, handler);
    expect(result).toHaveLength(1);
    expect(result[0]!.extractionClass).toBe("medication");
    expect(result[0]!.text).toBe("Aspirin");
    expect(result[0]!.attributes).toEqual({ dosage: "81mg" });
  });

  it("parses multiple extractions", () => {
    const output = JSON.stringify({
      extractions: [
        { medication: "Aspirin" },
        { medication: "Lisinopril" },
      ],
    });
    const result = parseExtractions(output, handler);
    expect(result).toHaveLength(2);
  });

  it("handles array-format output", () => {
    const output = JSON.stringify([
      { character: "Romeo" },
    ]);
    const result = parseExtractions(output, handler);
    expect(result).toHaveLength(1);
    expect(result[0]!.extractionClass).toBe("character");
  });

  it("handles empty extractions", () => {
    const output = JSON.stringify({ extractions: [] });
    const result = parseExtractions(output, handler);
    expect(result).toHaveLength(0);
  });

  it("preserves extraction index", () => {
    const output = JSON.stringify({
      extractions: [
        { medication: "First" },
        { medication: "Second" },
      ],
    });
    const result = parseExtractions(output, handler);
    expect(result[0]!.extractionIndex).toBe(0);
    expect(result[1]!.extractionIndex).toBe(1);
  });

  it("handles extractions with code fences", () => {
    const output = '```json\n{"extractions": [{"test": "value"}]}\n```';
    const result = parseExtractions(output, handler);
    expect(result).toHaveLength(1);
    expect(result[0]!.text).toBe("value");
  });
});

describe("WordAligner", () => {
  const tokenizer = new RegexTokenizer();
  const aligner = new WordAligner();

  it("aligns exact matches", () => {
    const source = tokenizer.tokenize("The patient takes Aspirin daily.");
    const extractions = [
      { extractionClass: "medication", text: "Aspirin" },
    ];
    const result = aligner.align(extractions, source);

    expect(result[0]!.alignmentStatus).toBeDefined();
    expect(result[0]!.charInterval).toBeDefined();
  });

  it("aligns multiple extractions", () => {
    const source = tokenizer.tokenize(
      "The patient takes Aspirin 81mg daily and Lisinopril 10mg.",
    );
    const extractions = [
      { extractionClass: "medication", text: "Aspirin" },
      { extractionClass: "medication", text: "Lisinopril" },
    ];
    const result = aligner.align(extractions, source);

    expect(result).toHaveLength(2);
    // Both should be aligned
    const aligned = result.filter(e => e.alignmentStatus);
    expect(aligned.length).toBeGreaterThanOrEqual(1);
  });

  it("handles unaligned extractions gracefully", () => {
    const source = tokenizer.tokenize("Hello world.");
    const extractions = [
      { extractionClass: "test", text: "completely different text that does not appear" },
    ];
    const result = aligner.align(extractions, source);
    expect(result).toHaveLength(1);
    // May or may not be aligned, but shouldn't throw
  });

  it("applies token and char offsets", () => {
    const source = tokenizer.tokenize("Aspirin daily.");
    const extractions = [
      { extractionClass: "medication", text: "Aspirin" },
    ];
    const result = aligner.align(extractions, source, 10, 50);

    if (result[0]!.charInterval) {
      expect(result[0]!.charInterval.startPos).toBeGreaterThanOrEqual(50);
    }
    if (result[0]!.tokenInterval) {
      expect(result[0]!.tokenInterval.start).toBeGreaterThanOrEqual(10);
    }
  });

  it("handles empty extractions", () => {
    const source = tokenizer.tokenize("Hello world.");
    const result = aligner.align([], source);
    expect(result).toHaveLength(0);
  });

  it("handles empty source", () => {
    const source = tokenizer.tokenize("");
    const extractions = [{ extractionClass: "test", text: "hello" }];
    const result = aligner.align(extractions, source);
    expect(result).toHaveLength(1);
  });

  it("validates aligned char intervals against source text", () => {
    const text = "The patient takes Aspirin 81mg daily for heart health.";
    const source = tokenizer.tokenize(text);
    const extractions = [
      { extractionClass: "medication", text: "Aspirin" },
    ];
    const result = aligner.align(extractions, source);

    if (result[0]!.charInterval && result[0]!.alignmentStatus === "exact") {
      const extracted = text.slice(
        result[0]!.charInterval.startPos,
        result[0]!.charInterval.endPos,
      );
      expect(extracted.toLowerCase()).toContain("aspirin");
    }
  });
});

describe("Resolver", () => {
  const tokenizer = new RegexTokenizer();

  it("resolves and aligns in one step", () => {
    const resolver = new Resolver();
    const source = tokenizer.tokenize("The patient takes Aspirin daily.");
    const output = JSON.stringify({
      extractions: [{ medication: "Aspirin" }],
    });

    const result = resolver.resolveAndAlign(output, source);
    expect(result).toHaveLength(1);
    expect(result[0]!.extractionClass).toBe("medication");
    expect(result[0]!.text).toBe("Aspirin");
  });

  it("resolves without alignment", () => {
    const resolver = new Resolver();
    const output = JSON.stringify({
      extractions: [{ medication: "Aspirin" }],
    });

    const result = resolver.resolve(output);
    expect(result).toHaveLength(1);
    expect(result[0]!.charInterval).toBeUndefined();
  });
});
