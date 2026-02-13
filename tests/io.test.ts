import { describe, it, expect } from "vitest";
import { encodeJsonl, decodeJsonl } from "../src/io";
import { createAnnotatedDocument, createExtraction } from "../src/core/data";

describe("io", () => {
  describe("encodeJsonl", () => {
    it("encodes a single document", () => {
      const doc = createAnnotatedDocument("Hello.", [
        createExtraction("test", "Hello"),
      ], "doc-1");
      const jsonl = encodeJsonl([doc]);
      const parsed = JSON.parse(jsonl);
      expect(parsed.id).toBe("doc-1");
      expect(parsed.extractions).toHaveLength(1);
    });

    it("encodes multiple documents as separate lines", () => {
      const docs = [
        createAnnotatedDocument("First.", [], "doc-1"),
        createAnnotatedDocument("Second.", [], "doc-2"),
      ];
      const jsonl = encodeJsonl(docs);
      const lines = jsonl.split("\n");
      expect(lines).toHaveLength(2);
    });

    it("encodes empty list", () => {
      expect(encodeJsonl([])).toBe("");
    });
  });

  describe("decodeJsonl", () => {
    it("decodes a single document", () => {
      const jsonl = JSON.stringify({
        id: "doc-1",
        text: "Hello.",
        extractions: [{ extractionClass: "test", text: "Hello" }],
      });
      const docs = decodeJsonl(jsonl);
      expect(docs).toHaveLength(1);
      expect(docs[0]!.id).toBe("doc-1");
      expect(docs[0]!.extractions).toHaveLength(1);
    });

    it("decodes multiple lines", () => {
      const line1 = JSON.stringify({ id: "doc-1", text: "First." });
      const line2 = JSON.stringify({ id: "doc-2", text: "Second." });
      const docs = decodeJsonl(`${line1}\n${line2}`);
      expect(docs).toHaveLength(2);
    });

    it("skips blank lines", () => {
      const line = JSON.stringify({ id: "doc-1" });
      const docs = decodeJsonl(`${line}\n\n\n`);
      expect(docs).toHaveLength(1);
    });

    it("round-trips with encodeJsonl", () => {
      const original = [
        createAnnotatedDocument("Text one.", [
          createExtraction("medication", "Aspirin", {
            charInterval: { startPos: 0, endPos: 7 },
            alignmentStatus: "exact",
            attributes: { dosage: "81mg" },
          }),
        ], "doc-1"),
      ];

      const jsonl = encodeJsonl(original);
      const decoded = decodeJsonl(jsonl);

      expect(decoded).toHaveLength(1);
      expect(decoded[0]!.id).toBe("doc-1");
      expect(decoded[0]!.extractions![0]!.text).toBe("Aspirin");
      expect(decoded[0]!.extractions![0]!.alignmentStatus).toBe("exact");
      expect(decoded[0]!.extractions![0]!.attributes?.dosage).toBe("81mg");
    });
  });
});
