import { describe, it, expect } from "vitest";
import {
  cleanLlmOutput,
  JsonFormatHandler,
  createFormatHandler,
} from "../../src/core/format-handler";

describe("cleanLlmOutput", () => {
  it("strips JSON code fences", () => {
    const input = '```json\n{"key": "value"}\n```';
    expect(cleanLlmOutput(input)).toBe('{"key": "value"}');
  });

  it("strips YAML code fences", () => {
    const input = "```yaml\nkey: value\n```";
    expect(cleanLlmOutput(input)).toBe("key: value");
  });

  it("strips generic code fences", () => {
    const input = "```\nsome content\n```";
    expect(cleanLlmOutput(input)).toBe("some content");
  });

  it("strips <think> tags", () => {
    const input = '<think>I need to extract...</think>\n{"key": "value"}';
    expect(cleanLlmOutput(input)).toBe('{"key": "value"}');
  });

  it("strips both think tags and code fences", () => {
    const input = '<think>reasoning</think>\n```json\n{"key": "value"}\n```';
    expect(cleanLlmOutput(input)).toBe('{"key": "value"}');
  });

  it("trims whitespace", () => {
    expect(cleanLlmOutput("  hello  ")).toBe("hello");
  });

  it("passes through clean text unchanged", () => {
    expect(cleanLlmOutput('{"key": "value"}')).toBe('{"key": "value"}');
  });
});

describe("JsonFormatHandler", () => {
  const handler = new JsonFormatHandler();

  it("parses clean JSON object", () => {
    const result = handler.parseOutput('{"extractions": []}');
    expect(result).toEqual({ extractions: [] });
  });

  it("parses JSON from code fences", () => {
    const result = handler.parseOutput('```json\n{"extractions": []}\n```');
    expect(result).toEqual({ extractions: [] });
  });

  it("parses JSON array", () => {
    const result = handler.parseOutput('[{"class": "test"}]');
    expect(result).toEqual([{ class: "test" }]);
  });

  it("extracts JSON object from surrounding text", () => {
    const result = handler.parseOutput('Here is the result: {"key": "value"} done');
    expect(result).toEqual({ key: "value" });
  });

  it("extracts JSON array from surrounding text", () => {
    const result = handler.parseOutput('Result: [1, 2, 3] end');
    expect(result).toEqual([1, 2, 3]);
  });

  it("throws ParseError for invalid JSON", () => {
    expect(() => handler.parseOutput("not json at all")).toThrow("Failed to parse JSON");
  });

  it("handles nested JSON", () => {
    const input = JSON.stringify({
      extractions: [{
        medication: "Aspirin",
        medication_attributes: { dosage: "81mg" },
      }],
    });
    const result = handler.parseOutput(input) as Record<string, unknown>;
    expect(result.extractions).toHaveLength(1);
  });

  it("handles JSON with think tags", () => {
    const input = '<think>Let me analyze...</think>{"result": true}';
    const result = handler.parseOutput(input);
    expect(result).toEqual({ result: true });
  });

  describe("formatExtractionExample", () => {
    it("formats extractions as JSON", () => {
      const result = handler.formatExtractionExample([
        { medication: "Aspirin", medication_attributes: { dosage: "81mg" } },
      ]);
      const parsed = JSON.parse(result);
      expect(parsed.extractions).toHaveLength(1);
      expect(parsed.extractions[0].medication).toBe("Aspirin");
    });
  });
});

describe("createFormatHandler", () => {
  it("creates JSON handler", () => {
    const handler = createFormatHandler("json");
    expect(handler.formatType).toBe("json");
  });

  it("creates YAML handler", () => {
    const handler = createFormatHandler("yaml");
    expect(handler.formatType).toBe("yaml");
  });
});
