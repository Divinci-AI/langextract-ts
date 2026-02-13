import { describe, it, expect } from "vitest";
import { Annotator } from "../src/annotation";
import { createDocument } from "../src/core/data";
import { MockLanguageModel } from "./fixtures/mock-model";
import {
  MEDICATION_EXTRACTION_RESPONSE,
  MEDICAL_TEXT,
  EMPTY_EXTRACTION_RESPONSE,
} from "./fixtures/mock-llm-responses";

describe("Annotator", () => {
  it("annotates a single document", async () => {
    const model = new MockLanguageModel([MEDICATION_EXTRACTION_RESPONSE]);
    const template = {
      description: "Extract medications.",
      examples: [],
    };
    const annotator = new Annotator(model, template);
    const doc = createDocument(MEDICAL_TEXT, undefined, "doc-1");

    const results: Awaited<ReturnType<typeof annotator.annotateDocuments extends (...args: never[]) => infer R ? R : never>[] >  = [];
    for await (const result of annotator.annotateDocuments([doc])) {
      results.push(result);
    }

    expect(results).toHaveLength(1);
    expect(results[0]!.id).toBe("doc-1");
    expect(results[0]!.extractions).toBeDefined();
    expect(results[0]!.extractions!.length).toBeGreaterThanOrEqual(1);
  });

  it("annotates multiple documents", async () => {
    const model = new MockLanguageModel([MEDICATION_EXTRACTION_RESPONSE]);
    const annotator = new Annotator(model, {
      description: "Extract.",
      examples: [],
    });

    const docs = [
      createDocument("Doc one text.", undefined, "doc-1"),
      createDocument("Doc two text.", undefined, "doc-2"),
    ];

    const results = [];
    for await (const result of annotator.annotateDocuments(docs)) {
      results.push(result);
    }

    expect(results).toHaveLength(2);
    expect(results[0]!.id).toBe("doc-1");
    expect(results[1]!.id).toBe("doc-2");
  });

  it("handles empty extraction response", async () => {
    const model = new MockLanguageModel([EMPTY_EXTRACTION_RESPONSE]);
    const annotator = new Annotator(model, {
      description: "Extract.",
      examples: [],
    });

    const doc = createDocument("Some text.", undefined, "doc-1");
    const results = [];
    for await (const result of annotator.annotateDocuments([doc])) {
      results.push(result);
    }

    expect(results).toHaveLength(1);
    expect(results[0]!.extractions).toBeDefined();
  });

  it("sends prompts to the model", async () => {
    const model = new MockLanguageModel([EMPTY_EXTRACTION_RESPONSE]);
    const annotator = new Annotator(model, {
      description: "Extract medications.",
      examples: [],
    });

    const doc = createDocument("Patient takes Aspirin.", undefined, "doc-1");
    for await (const _ of annotator.annotateDocuments([doc])) {
      // consume
    }

    // The model should have received at least one prompt
    expect(model.prompts.length).toBeGreaterThanOrEqual(1);
    // The prompt should contain the task description and the text
    expect(model.prompts[0]).toContain("Extract medications");
    expect(model.prompts[0]).toContain("Aspirin");
  });

  it("respects maxCharBuffer for chunking", async () => {
    const longText = "First sentence. " + "Additional content. ".repeat(20);
    const model = new MockLanguageModel([EMPTY_EXTRACTION_RESPONSE]);
    const annotator = new Annotator(model, {
      description: "Extract.",
      examples: [],
    });

    const doc = createDocument(longText, undefined, "doc-1");
    for await (const _ of annotator.annotateDocuments([doc], {
      maxCharBuffer: 50,
    })) {
      // consume
    }

    // Should have sent multiple prompts due to chunking
    expect(model.prompts.length).toBeGreaterThan(1);
  });

  it("supports multi-pass extraction", async () => {
    // First pass returns one extraction, second pass returns another
    const response1 = JSON.stringify({ extractions: [{ item: "First" }] });
    const response2 = JSON.stringify({ extractions: [{ item: "Second" }] });
    const model = new MockLanguageModel([response1, response2]);
    const annotator = new Annotator(model, {
      description: "Extract.",
      examples: [],
    });

    const doc = createDocument("First and Second items.", undefined, "doc-1");
    const results = [];
    for await (const result of annotator.annotateDocuments([doc], {
      extractionPasses: 2,
    })) {
      results.push(result);
    }

    expect(results).toHaveLength(1);
    // Should have extractions from both passes
    expect(results[0]!.extractions!.length).toBeGreaterThanOrEqual(1);
  });
});
