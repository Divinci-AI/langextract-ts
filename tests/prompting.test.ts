import { describe, it, expect } from "vitest";
import { QAPromptBuilder, ContextAwarePromptBuilder } from "../src/prompting";

describe("QAPromptBuilder", () => {
  const template = {
    description: "Extract all medications with their dosage.",
    examples: [
      {
        text: "She takes Lisinopril 10mg.",
        extractions: [
          {
            extractionClass: "medication",
            text: "Lisinopril",
            attributes: { dosage: "10mg" },
          },
        ],
      },
    ],
  };

  const builder = new QAPromptBuilder(template);

  it("includes the description", () => {
    const prompt = builder.buildPrompt("test text");
    expect(prompt).toContain("Extract all medications");
  });

  it("includes few-shot examples", () => {
    const prompt = builder.buildPrompt("test text");
    expect(prompt).toContain("Q: She takes Lisinopril 10mg.");
    expect(prompt).toContain("A:");
    expect(prompt).toContain("Lisinopril");
  });

  it("includes the query text", () => {
    const prompt = builder.buildPrompt("Patient takes Aspirin.");
    expect(prompt).toContain("Q: Patient takes Aspirin.");
    // Should end with "A:"
    expect(prompt.trim().endsWith("A:")).toBe(true);
  });

  it("includes additional context when provided", () => {
    const prompt = builder.buildPrompt("test", "This is a medical record.");
    expect(prompt).toContain("This is a medical record.");
  });

  it("handles empty examples", () => {
    const emptyBuilder = new QAPromptBuilder({
      description: "Extract items.",
      examples: [],
    });
    const prompt = emptyBuilder.buildPrompt("test");
    expect(prompt).toContain("Extract items.");
    expect(prompt).toContain("Q: test");
    expect(prompt).not.toContain("Examples");
  });
});

describe("ContextAwarePromptBuilder", () => {
  const template = {
    description: "Extract entities.",
    examples: [],
  };

  it("adds previous chunk context", () => {
    const builder = new ContextAwarePromptBuilder(template, 50);

    // First call: no previous context
    const prompt1 = builder.buildPrompt("First chunk text.", "doc-1");
    expect(prompt1).not.toContain("[Previous text]");

    // Second call: should include context from first chunk
    const prompt2 = builder.buildPrompt("Second chunk text.", "doc-1");
    expect(prompt2).toContain("[Previous text]");
    expect(prompt2).toContain("First chunk text");
  });

  it("respects context window size", () => {
    const builder = new ContextAwarePromptBuilder(template, 10);

    builder.buildPrompt("A very long first chunk that exceeds the window.", "doc-1");
    const prompt2 = builder.buildPrompt("Second.", "doc-1");

    // Should only include last 10 chars of previous chunk
    expect(prompt2).toContain("[Previous text]");
    expect(prompt2).toContain("..."); // truncation indicator
  });

  it("tracks contexts per document", () => {
    const builder = new ContextAwarePromptBuilder(template, 100);

    builder.buildPrompt("Doc1 chunk1.", "doc-1");
    builder.buildPrompt("Doc2 chunk1.", "doc-2");

    const prompt = builder.buildPrompt("Doc1 chunk2.", "doc-1");
    expect(prompt).toContain("Doc1 chunk1");
    expect(prompt).not.toContain("Doc2 chunk1");
  });

  it("resets contexts", () => {
    const builder = new ContextAwarePromptBuilder(template, 100);
    builder.buildPrompt("first.", "doc-1");
    builder.reset();

    const prompt = builder.buildPrompt("second.", "doc-1");
    expect(prompt).not.toContain("[Previous text]");
  });
});
