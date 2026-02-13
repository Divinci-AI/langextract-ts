import { describe, it, expect } from "vitest";
import {
  createDocument,
  createAnnotatedDocument,
  createExtraction,
  EXTRACTIONS_KEY,
  ATTRIBUTE_SUFFIX,
  CharIntervalSchema,
  TokenIntervalSchema,
  ExtractionSchema,
  ExampleDataSchema,
  DocumentSchema,
  AnnotatedDocumentSchema,
} from "../../src/core/data";
import type { Extraction, Document, AnnotatedDocument, ExampleData } from "../../src/core/data";

describe("core/data", () => {
  describe("createDocument", () => {
    it("creates a document with auto-generated ID", () => {
      const doc = createDocument("Hello world");
      expect(doc.id).toBeDefined();
      expect(doc.id.length).toBeGreaterThan(0);
      expect(doc.text).toBe("Hello world");
      expect(doc.context).toBeUndefined();
    });

    it("creates a document with custom ID", () => {
      const doc = createDocument("text", "context", "my-id");
      expect(doc.id).toBe("my-id");
      expect(doc.text).toBe("text");
      expect(doc.context).toBe("context");
    });

    it("generates unique IDs", () => {
      const doc1 = createDocument("a");
      const doc2 = createDocument("b");
      expect(doc1.id).not.toBe(doc2.id);
    });
  });

  describe("createAnnotatedDocument", () => {
    it("creates with defaults", () => {
      const doc = createAnnotatedDocument();
      expect(doc.id).toBeDefined();
      expect(doc.text).toBeUndefined();
      expect(doc.extractions).toEqual([]);
    });

    it("creates with provided values", () => {
      const extractions: Extraction[] = [
        createExtraction("medication", "Aspirin"),
      ];
      const doc = createAnnotatedDocument("some text", extractions, "doc-1");
      expect(doc.id).toBe("doc-1");
      expect(doc.text).toBe("some text");
      expect(doc.extractions).toHaveLength(1);
    });
  });

  describe("createExtraction", () => {
    it("creates a minimal extraction", () => {
      const ext = createExtraction("character", "Romeo");
      expect(ext.extractionClass).toBe("character");
      expect(ext.text).toBe("Romeo");
      expect(ext.charInterval).toBeUndefined();
      expect(ext.alignmentStatus).toBeUndefined();
    });

    it("creates an extraction with all options", () => {
      const ext = createExtraction("medication", "Aspirin", {
        charInterval: { startPos: 10, endPos: 17 },
        alignmentStatus: "exact",
        attributes: { dosage: "81mg", frequency: "daily" },
        extractionIndex: 0,
      });
      expect(ext.charInterval?.startPos).toBe(10);
      expect(ext.alignmentStatus).toBe("exact");
      expect(ext.attributes?.dosage).toBe("81mg");
      expect(ext.extractionIndex).toBe(0);
    });
  });

  describe("constants", () => {
    it("EXTRACTIONS_KEY is 'extractions'", () => {
      expect(EXTRACTIONS_KEY).toBe("extractions");
    });

    it("ATTRIBUTE_SUFFIX is '_attributes'", () => {
      expect(ATTRIBUTE_SUFFIX).toBe("_attributes");
    });
  });

  describe("Zod schemas", () => {
    describe("CharIntervalSchema", () => {
      it("accepts valid intervals", () => {
        const result = CharIntervalSchema.safeParse({ startPos: 0, endPos: 10 });
        expect(result.success).toBe(true);
      });

      it("accepts zero-length intervals", () => {
        const result = CharIntervalSchema.safeParse({ startPos: 5, endPos: 5 });
        expect(result.success).toBe(true);
      });

      it("rejects negative positions", () => {
        const result = CharIntervalSchema.safeParse({ startPos: -1, endPos: 10 });
        expect(result.success).toBe(false);
      });

      it("rejects endPos < startPos", () => {
        const result = CharIntervalSchema.safeParse({ startPos: 10, endPos: 5 });
        expect(result.success).toBe(false);
      });
    });

    describe("TokenIntervalSchema", () => {
      it("accepts valid intervals", () => {
        const result = TokenIntervalSchema.safeParse({ start: 0, end: 5 });
        expect(result.success).toBe(true);
      });

      it("rejects end < start", () => {
        const result = TokenIntervalSchema.safeParse({ start: 5, end: 2 });
        expect(result.success).toBe(false);
      });
    });

    describe("ExtractionSchema", () => {
      it("accepts a minimal extraction", () => {
        const result = ExtractionSchema.safeParse({
          extractionClass: "character",
          text: "Romeo",
        });
        expect(result.success).toBe(true);
      });

      it("accepts a full extraction", () => {
        const result = ExtractionSchema.safeParse({
          extractionClass: "medication",
          text: "Aspirin",
          charInterval: { startPos: 0, endPos: 7 },
          alignmentStatus: "exact",
          extractionIndex: 0,
          attributes: { dosage: "81mg" },
        });
        expect(result.success).toBe(true);
      });

      it("rejects empty extractionClass", () => {
        const result = ExtractionSchema.safeParse({
          extractionClass: "",
          text: "test",
        });
        expect(result.success).toBe(false);
      });

      it("accepts string array attributes", () => {
        const result = ExtractionSchema.safeParse({
          extractionClass: "item",
          text: "test",
          attributes: { tags: ["a", "b"] },
        });
        expect(result.success).toBe(true);
      });
    });

    describe("ExampleDataSchema", () => {
      it("accepts valid example data", () => {
        const result = ExampleDataSchema.safeParse({
          text: "The patient takes Aspirin 81mg daily.",
          extractions: [{
            extractionClass: "medication",
            text: "Aspirin",
          }],
        });
        expect(result.success).toBe(true);
      });

      it("rejects empty text", () => {
        const result = ExampleDataSchema.safeParse({
          text: "",
          extractions: [{ extractionClass: "a", text: "b" }],
        });
        expect(result.success).toBe(false);
      });

      it("rejects empty extractions array", () => {
        const result = ExampleDataSchema.safeParse({
          text: "some text",
          extractions: [],
        });
        expect(result.success).toBe(false);
      });
    });

    describe("DocumentSchema", () => {
      it("accepts valid document", () => {
        const result = DocumentSchema.safeParse({
          id: "doc-1",
          text: "Hello world",
        });
        expect(result.success).toBe(true);
      });

      it("accepts document with context", () => {
        const result = DocumentSchema.safeParse({
          id: "doc-1",
          text: "Hello",
          context: "Greeting text",
        });
        expect(result.success).toBe(true);
      });
    });

    describe("AnnotatedDocumentSchema", () => {
      it("accepts minimal annotated document", () => {
        const result = AnnotatedDocumentSchema.safeParse({});
        expect(result.success).toBe(true);
      });

      it("accepts full annotated document", () => {
        const result = AnnotatedDocumentSchema.safeParse({
          id: "doc-1",
          text: "some text",
          extractions: [{ extractionClass: "test", text: "some" }],
        });
        expect(result.success).toBe(true);
      });
    });
  });
});
