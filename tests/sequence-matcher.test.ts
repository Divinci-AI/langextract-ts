import { describe, it, expect } from "vitest";
import { SequenceMatcher } from "../src/sequence-matcher";

describe("SequenceMatcher", () => {
  describe("getMatchingBlocks", () => {
    it("finds exact match for identical sequences", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "c"],
        ["a", "b", "c"],
      );
      const blocks = sm.getMatchingBlocks();
      // Should have one big match + sentinel
      expect(blocks).toEqual([
        [0, 0, 3],
        [3, 3, 0], // sentinel
      ]);
    });

    it("finds common subsequence", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "c", "d"],
        ["b", "c", "d", "e"],
      );
      const blocks = sm.getMatchingBlocks();
      // "b", "c", "d" is common
      const nonSentinel = blocks.filter(([, , n]) => n > 0);
      expect(nonSentinel).toEqual([[1, 0, 3]]);
    });

    it("handles no common elements", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "c"],
        ["x", "y", "z"],
      );
      const blocks = sm.getMatchingBlocks();
      // Only sentinel
      expect(blocks).toEqual([[3, 3, 0]]);
    });

    it("handles empty sequences", () => {
      const sm = new SequenceMatcher<string>([], []);
      const blocks = sm.getMatchingBlocks();
      expect(blocks).toEqual([[0, 0, 0]]);
    });

    it("handles one empty sequence", () => {
      const sm = new SequenceMatcher(["a", "b"], []);
      const blocks = sm.getMatchingBlocks();
      expect(blocks).toEqual([[2, 0, 0]]);
    });

    it("finds multiple matching blocks", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "x", "c", "d"],
        ["a", "b", "y", "c", "d"],
      );
      const blocks = sm.getMatchingBlocks();
      const nonSentinel = blocks.filter(([, , n]) => n > 0);
      expect(nonSentinel).toEqual([
        [0, 0, 2], // "a", "b"
        [3, 3, 2], // "c", "d"
      ]);
    });

    it("results are cached", () => {
      const sm = new SequenceMatcher(["a", "b"], ["a", "b"]);
      const blocks1 = sm.getMatchingBlocks();
      const blocks2 = sm.getMatchingBlocks();
      expect(blocks1).toBe(blocks2); // Same reference
    });

    it("cache invalidates on setSeqs", () => {
      const sm = new SequenceMatcher(["a"], ["a"]);
      const blocks1 = sm.getMatchingBlocks();
      sm.setSeqs(["b"], ["b"]);
      const blocks2 = sm.getMatchingBlocks();
      expect(blocks1).not.toBe(blocks2);
    });
  });

  describe("ratio", () => {
    it("returns 1.0 for identical sequences", () => {
      const sm = new SequenceMatcher(
        ["the", "quick", "brown", "fox"],
        ["the", "quick", "brown", "fox"],
      );
      expect(sm.ratio()).toBe(1.0);
    });

    it("returns 0.0 for completely different sequences", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "c"],
        ["x", "y", "z"],
      );
      expect(sm.ratio()).toBe(0.0);
    });

    it("returns 1.0 for two empty sequences", () => {
      const sm = new SequenceMatcher<string>([], []);
      expect(sm.ratio()).toBe(1.0);
    });

    it("returns correct ratio for partial match", () => {
      const sm = new SequenceMatcher(
        ["a", "b", "c", "d"],
        ["b", "c", "d", "e"],
      );
      // 3 matching out of 4+4=8 total: 2*3/8 = 0.75
      expect(sm.ratio()).toBe(0.75);
    });

    it("handles single-element sequences", () => {
      const sm = new SequenceMatcher(["a"], ["a"]);
      expect(sm.ratio()).toBe(1.0);

      sm.setSeqs(["a"], ["b"]);
      expect(sm.ratio()).toBe(0.0);
    });
  });

  describe("setSeqA / setSeqB", () => {
    it("allows changing sequence A independently", () => {
      const sm = new SequenceMatcher(["a", "b"], ["a", "b"]);
      expect(sm.ratio()).toBe(1.0);

      sm.setSeqA(["c", "d"]);
      expect(sm.ratio()).toBe(0.0);
    });

    it("allows changing sequence B independently", () => {
      const sm = new SequenceMatcher(["a", "b"], ["a", "b"]);
      expect(sm.ratio()).toBe(1.0);

      sm.setSeqB(["c", "d"]);
      expect(sm.ratio()).toBe(0.0);
    });
  });

  describe("autojunk", () => {
    it("filters popular elements in large sequences", () => {
      // Create a sequence where "x" appears in > 1% of b
      const b = Array.from({ length: 200 }, (_, i) => i < 5 ? "x" : `token${i}`);
      const a = ["x", "x", "x"];
      const sm = new SequenceMatcher(a, b, null, true);

      // With autojunk, "x" appears in 5/200 = 2.5% > 1%, so it's excluded
      // The ratio should be 0 since "x" is junked
      expect(sm.ratio()).toBe(0.0);
    });

    it("can be disabled", () => {
      const b = Array.from({ length: 200 }, (_, i) => i < 5 ? "x" : `token${i}`);
      const a = ["x"];
      const sm = new SequenceMatcher(a, b, null, false);

      // Without autojunk, "x" should match
      expect(sm.ratio()).toBeGreaterThan(0);
    });
  });

  describe("real-world text matching", () => {
    it("matches medical text tokens", () => {
      const source = "The patient takes Aspirin 81mg daily for heart health".split(" ");
      const extraction = "Aspirin 81mg daily".split(" ");
      const sm = new SequenceMatcher(source, extraction);

      const blocks = sm.getMatchingBlocks();
      const nonSentinel = blocks.filter(([, , n]) => n > 0);
      expect(nonSentinel.length).toBeGreaterThan(0);
      expect(sm.ratio()).toBeGreaterThanOrEqual(0.5);
    });

    it("finds partial matches in different contexts", () => {
      const source = "Romeo oh Romeo wherefore art thou Romeo".split(" ");
      const extraction = "Romeo".split(" ");
      const sm = new SequenceMatcher(source, extraction);

      const blocks = sm.getMatchingBlocks();
      const nonSentinel = blocks.filter(([, , n]) => n > 0);
      expect(nonSentinel.length).toBeGreaterThan(0);
    });
  });
});
