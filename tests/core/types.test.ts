import { describe, it, expect } from "vitest";
import type {
  AlignmentStatus,
  CharInterval,
  Constraint,
  FormatType,
  InferOptions,
  ScoredOutput,
  Token,
  TokenInterval,
  TokenType,
  TokenizedText,
} from "../../src/core/types";
import { DEFAULT_CONSTRAINT } from "../../src/core/types";

describe("core/types", () => {
  describe("DEFAULT_CONSTRAINT", () => {
    it("has constraintType 'none'", () => {
      expect(DEFAULT_CONSTRAINT.constraintType).toBe("none");
    });
  });

  describe("CharInterval", () => {
    it("represents a character-level range", () => {
      const interval: CharInterval = { startPos: 0, endPos: 10 };
      expect(interval.startPos).toBe(0);
      expect(interval.endPos).toBe(10);
    });
  });

  describe("TokenInterval", () => {
    it("represents a token-level range", () => {
      const interval: TokenInterval = { start: 0, end: 5 };
      expect(interval.start).toBe(0);
      expect(interval.end).toBe(5);
    });
  });

  describe("Token", () => {
    it("holds text, position, and type", () => {
      const token: Token = {
        text: "hello",
        charInterval: { startPos: 0, endPos: 5 },
        tokenType: "word",
      };
      expect(token.text).toBe("hello");
      expect(token.tokenType).toBe("word");
      expect(token.charInterval.startPos).toBe(0);
      expect(token.charInterval.endPos).toBe(5);
    });

    it("supports firstTokenAfterNewline flag", () => {
      const token: Token = {
        text: "World",
        charInterval: { startPos: 7, endPos: 12 },
        tokenType: "word",
        firstTokenAfterNewline: true,
      };
      expect(token.firstTokenAfterNewline).toBe(true);
    });
  });

  describe("TokenizedText", () => {
    it("pairs source text with its tokens", () => {
      const tokenized: TokenizedText = {
        text: "hello world",
        tokens: [
          { text: "hello", charInterval: { startPos: 0, endPos: 5 }, tokenType: "word" },
          { text: "world", charInterval: { startPos: 6, endPos: 11 }, tokenType: "word" },
        ],
      };
      expect(tokenized.tokens).toHaveLength(2);
      expect(tokenized.text).toBe("hello world");
    });
  });

  describe("ScoredOutput", () => {
    it("holds optional score and output", () => {
      const output: ScoredOutput = { score: 0.95, output: '{"extractions": []}' };
      expect(output.score).toBe(0.95);
      expect(output.output).toBeDefined();
    });

    it("allows undefined fields", () => {
      const output: ScoredOutput = {};
      expect(output.score).toBeUndefined();
      expect(output.output).toBeUndefined();
    });
  });

  describe("type literals", () => {
    it("AlignmentStatus values are correct", () => {
      const statuses: AlignmentStatus[] = ["exact", "greater", "lesser", "fuzzy"];
      expect(statuses).toHaveLength(4);
    });

    it("TokenType values are correct", () => {
      const types: TokenType[] = ["word", "number", "punctuation"];
      expect(types).toHaveLength(3);
    });

    it("FormatType values are correct", () => {
      const formats: FormatType[] = ["json", "yaml"];
      expect(formats).toHaveLength(2);
    });
  });
});
