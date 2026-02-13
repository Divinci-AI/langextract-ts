import { describe, it, expect } from "vitest";
import { chunkDocument, chunkDocuments, type TextChunk } from "../src/chunking";
import { createDocument } from "../src/core/data";
import { RegexTokenizer } from "../src/core/tokenizer";

describe("chunkDocument", () => {
  it("chunks short text into a single chunk", () => {
    const doc = createDocument("Hello world.");
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 1000 })];
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.text).toContain("Hello world");
  });

  it("preserves character intervals", () => {
    const text = "Hello world.";
    const doc = createDocument(text);
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 1000 })];
    for (const chunk of chunks) {
      const reconstructed = text.slice(chunk.charInterval.startPos, chunk.charInterval.endPos);
      expect(reconstructed).toBe(chunk.text);
    }
  });

  it("includes document ID in chunks", () => {
    const doc = createDocument("Hello.", undefined, "doc-1");
    const chunks = [...chunkDocument(doc)];
    expect(chunks[0]!.documentId).toBe("doc-1");
  });

  it("splits at sentence boundaries (Strategy C)", () => {
    const doc = createDocument(
      "First sentence. Second sentence. Third sentence.",
    );
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 35 })];
    // Should have multiple chunks split at sentence boundaries
    expect(chunks.length).toBeGreaterThan(1);
    // Each chunk should contain complete sentences (ending with period)
    for (const chunk of chunks) {
      expect(chunk.text.trim().endsWith(".")).toBe(true);
    }
  });

  it("handles long sentences (Strategy A)", () => {
    // Create a sentence longer than the buffer
    const longSentence = "word ".repeat(50).trim() + ".";
    const doc = createDocument(longSentence);
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 50 })];
    expect(chunks.length).toBeGreaterThan(1);
  });

  it("handles oversized single tokens (Strategy B)", () => {
    // A single very long token
    const longToken = "a".repeat(200);
    const doc = createDocument(longToken);
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 50 })];
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    // The long token should be in its own chunk
    expect(chunks.some(c => c.text.includes("a".repeat(50)))).toBe(true);
  });

  it("sanitizes whitespace in chunk text", () => {
    const doc = createDocument("Hello   world\n\tnow.");
    const chunks = [...chunkDocument(doc)];
    expect(chunks[0]!.sanitizedText).toBe("Hello world now.");
  });

  it("handles empty document", () => {
    const doc = createDocument("");
    const chunks = [...chunkDocument(doc)];
    expect(chunks).toHaveLength(0);
  });

  it("throws on invalid maxCharBuffer", () => {
    const doc = createDocument("Hello.");
    expect(() => [...chunkDocument(doc, { maxCharBuffer: 0 })]).toThrow(
      "maxCharBuffer must be >= 1",
    );
  });

  it("accumulates multiple sentences within buffer (Strategy C)", () => {
    const doc = createDocument("A. B. C. D. E.");
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 1000 })];
    // All sentences should fit in one chunk
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.text).toContain("A");
    expect(chunks[0]!.text).toContain("E");
  });

  it("uses newline as break point for long sentences", () => {
    const text = "This is line one which is quite long\nThis is line two which is also long.";
    const doc = createDocument(text);
    const chunks = [...chunkDocument(doc, { maxCharBuffer: 40 })];
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe("chunkDocuments", () => {
  it("chunks multiple documents", () => {
    const docs = [
      createDocument("First document.", undefined, "doc-1"),
      createDocument("Second document.", undefined, "doc-2"),
    ];
    const chunks = [...chunkDocuments(docs)];
    expect(chunks.length).toBeGreaterThanOrEqual(2);

    const doc1Chunks = chunks.filter(c => c.documentId === "doc-1");
    const doc2Chunks = chunks.filter(c => c.documentId === "doc-2");
    expect(doc1Chunks.length).toBeGreaterThanOrEqual(1);
    expect(doc2Chunks.length).toBeGreaterThanOrEqual(1);
  });

  it("handles empty document list", () => {
    const chunks = [...chunkDocuments([])];
    expect(chunks).toHaveLength(0);
  });
});
