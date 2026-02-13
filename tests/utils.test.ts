import { describe, it, expect } from "vitest";
import {
  Semaphore,
  mapConcurrent,
  batched,
  escapeHtml,
  sanitizeWhitespace,
} from "../src/utils";

describe("utils", () => {
  describe("Semaphore", () => {
    it("throws on invalid permits", () => {
      expect(() => new Semaphore(0)).toThrow("permits must be >= 1");
      expect(() => new Semaphore(-1)).toThrow("permits must be >= 1");
    });

    it("allows immediate acquire when permits available", async () => {
      const sem = new Semaphore(2);
      await sem.acquire(); // permit 1
      await sem.acquire(); // permit 2
      // Third acquire should block — release one to unblock
      let resolved = false;
      const p = sem.acquire().then(() => { resolved = true; });
      // Not yet resolved
      expect(resolved).toBe(false);
      sem.release();
      await p;
      expect(resolved).toBe(true);
    });

    it("processes in FIFO order", async () => {
      const sem = new Semaphore(1);
      await sem.acquire();

      const order: number[] = [];
      const p1 = sem.acquire().then(() => { order.push(1); });
      const p2 = sem.acquire().then(() => { order.push(2); });

      sem.release(); // unblocks p1
      await p1;
      sem.release(); // unblocks p2
      await p2;

      expect(order).toEqual([1, 2]);
    });
  });

  describe("mapConcurrent", () => {
    it("processes items with bounded concurrency", async () => {
      const items = [1, 2, 3, 4, 5];
      const results: number[] = [];

      for await (const result of mapConcurrent(
        items,
        async (n) => n * 2,
        2,
      )) {
        results.push(result);
      }

      expect(results).toEqual([2, 4, 6, 8, 10]);
    });

    it("preserves order", async () => {
      const items = [100, 50, 10]; // different "delays"
      const results: number[] = [];

      for await (const result of mapConcurrent(
        items,
        async (n) => {
          await new Promise((r) => setTimeout(r, n));
          return n;
        },
        3,
      )) {
        results.push(result);
      }

      // Order should be preserved despite different "processing times"
      expect(results).toEqual([100, 50, 10]);
    });

    it("handles empty input", async () => {
      const results: number[] = [];
      for await (const result of mapConcurrent([], async (n: number) => n, 2)) {
        results.push(result);
      }
      expect(results).toEqual([]);
    });
  });

  describe("batched", () => {
    it("splits into equal batches", () => {
      const result = [...batched([1, 2, 3, 4], 2)];
      expect(result).toEqual([[1, 2], [3, 4]]);
    });

    it("handles remainder batch", () => {
      const result = [...batched([1, 2, 3, 4, 5], 2)];
      expect(result).toEqual([[1, 2], [3, 4], [5]]);
    });

    it("handles single-item batches", () => {
      const result = [...batched([1, 2, 3], 1)];
      expect(result).toEqual([[1], [2], [3]]);
    });

    it("handles batch larger than input", () => {
      const result = [...batched([1, 2], 10)];
      expect(result).toEqual([[1, 2]]);
    });

    it("handles empty input", () => {
      const result = [...batched([], 5)];
      expect(result).toEqual([]);
    });

    it("throws on invalid batch size", () => {
      expect(() => [...batched([1], 0)]).toThrow("Batch size must be >= 1");
    });
  });

  describe("escapeHtml", () => {
    it("escapes all HTML entities", () => {
      expect(escapeHtml('<script>alert("xss")</script>')).toBe(
        "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
      );
    });

    it("escapes ampersands", () => {
      expect(escapeHtml("a & b")).toBe("a &amp; b");
    });

    it("escapes single quotes", () => {
      expect(escapeHtml("it's")).toBe("it&#039;s");
    });

    it("returns empty string for empty input", () => {
      expect(escapeHtml("")).toBe("");
    });

    it("passes through plain text unchanged", () => {
      expect(escapeHtml("Hello World")).toBe("Hello World");
    });
  });

  describe("sanitizeWhitespace", () => {
    it("collapses consecutive spaces", () => {
      expect(sanitizeWhitespace("hello   world")).toBe("hello world");
    });

    it("collapses mixed whitespace", () => {
      expect(sanitizeWhitespace("hello\n\t  world")).toBe("hello world");
    });

    it("trims leading/trailing whitespace", () => {
      expect(sanitizeWhitespace("  hello  ")).toBe("hello");
    });

    it("handles empty string", () => {
      expect(sanitizeWhitespace("")).toBe("");
    });

    it("handles whitespace-only string", () => {
      expect(sanitizeWhitespace("   \n\t  ")).toBe("");
    });
  });
});
