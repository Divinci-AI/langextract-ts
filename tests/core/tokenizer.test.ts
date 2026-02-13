import { describe, it, expect } from "vitest";
import {
  RegexTokenizer,
  UnicodeTokenizer,
  findSentenceEnd,
  iterateSentences,
} from "../../src/core/tokenizer";

describe("RegexTokenizer", () => {
  const tokenizer = new RegexTokenizer();

  it("tokenizes simple English text", () => {
    const result = tokenizer.tokenize("Hello world");
    expect(result.tokens).toHaveLength(2);
    expect(result.tokens[0]!.text).toBe("Hello");
    expect(result.tokens[0]!.tokenType).toBe("word");
    expect(result.tokens[1]!.text).toBe("world");
    expect(result.tokens[1]!.tokenType).toBe("word");
  });

  it("preserves character positions", () => {
    const result = tokenizer.tokenize("Hello world");
    expect(result.tokens[0]!.charInterval).toEqual({ startPos: 0, endPos: 5 });
    expect(result.tokens[1]!.charInterval).toEqual({ startPos: 6, endPos: 11 });
  });

  it("classifies numbers", () => {
    const result = tokenizer.tokenize("I have 42 cats");
    expect(result.tokens[2]!.text).toBe("42");
    expect(result.tokens[2]!.tokenType).toBe("number");
  });

  it("classifies punctuation", () => {
    const result = tokenizer.tokenize("Hello, world!");
    const comma = result.tokens.find(t => t.text === ",");
    const excl = result.tokens.find(t => t.text === "!");
    expect(comma?.tokenType).toBe("punctuation");
    expect(excl?.tokenType).toBe("punctuation");
  });

  it("detects tokens after newlines", () => {
    const result = tokenizer.tokenize("Hello\nWorld");
    expect(result.tokens[1]!.text).toBe("World");
    expect(result.tokens[1]!.firstTokenAfterNewline).toBe(true);
  });

  it("handles empty text", () => {
    const result = tokenizer.tokenize("");
    expect(result.tokens).toHaveLength(0);
  });

  it("handles text with only whitespace", () => {
    const result = tokenizer.tokenize("   \n\t  ");
    expect(result.tokens).toHaveLength(0);
  });

  it("handles mixed content", () => {
    const result = tokenizer.tokenize("The patient takes Aspirin 81mg daily.");
    const texts = result.tokens.map(t => t.text);
    expect(texts).toContain("Aspirin");
    expect(texts).toContain("81");
    expect(texts).toContain("mg");
    expect(texts).toContain(".");
  });

  it("handles grouped identical punctuation", () => {
    const result = tokenizer.tokenize("Wait...");
    const dots = result.tokens.find(t => t.text === "...");
    expect(dots).toBeDefined();
    expect(dots?.tokenType).toBe("punctuation");
  });

  it("character positions allow exact text reconstruction", () => {
    const text = "Hello, beautiful world! How are you?";
    const result = tokenizer.tokenize(text);
    for (const token of result.tokens) {
      const reconstructed = text.slice(token.charInterval.startPos, token.charInterval.endPos);
      expect(reconstructed).toBe(token.text);
    }
  });
});

describe("UnicodeTokenizer", () => {
  const tokenizer = new UnicodeTokenizer();

  it("tokenizes English text", () => {
    const result = tokenizer.tokenize("Hello world");
    expect(result.tokens).toHaveLength(2);
    expect(result.tokens[0]!.text).toBe("Hello");
    expect(result.tokens[1]!.text).toBe("world");
  });

  it("tokenizes CJK text (each character is a token)", () => {
    const result = tokenizer.tokenize("東京タワー");
    // Each CJK character should be its own token
    expect(result.tokens.length).toBeGreaterThanOrEqual(4);
  });

  it("preserves character positions for Unicode text", () => {
    const text = "Hello 世界";
    const result = tokenizer.tokenize(text);
    for (const token of result.tokens) {
      const reconstructed = text.slice(token.charInterval.startPos, token.charInterval.endPos);
      expect(reconstructed).toBe(token.text);
    }
  });

  it("handles mixed Latin and CJK", () => {
    const text = "I love 東京";
    const result = tokenizer.tokenize(text);
    const texts = result.tokens.map(t => t.text);
    expect(texts).toContain("I");
    expect(texts).toContain("love");
    // CJK characters should be tokenized
    expect(texts.some(t => /[\u4E00-\u9FFF]/.test(t))).toBe(true);
  });

  it("handles punctuation in Unicode text", () => {
    const result = tokenizer.tokenize("Hello！World");
    expect(result.tokens.some(t => t.text === "！")).toBe(true);
  });

  it("handles empty text", () => {
    const result = tokenizer.tokenize("");
    expect(result.tokens).toHaveLength(0);
  });

  it("handles Arabic text", () => {
    const result = tokenizer.tokenize("مرحبا بالعالم");
    expect(result.tokens.length).toBeGreaterThanOrEqual(2);
    for (const token of result.tokens) {
      expect(token.charInterval.startPos).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("findSentenceEnd", () => {
  const tokenizer = new RegexTokenizer();

  it("finds period as sentence end", () => {
    const { tokens } = tokenizer.tokenize("Hello world. Goodbye.");
    const end = findSentenceEnd(tokens, 0);
    // Should end after "." (inclusive of the period)
    const sentTokens = tokens.slice(0, end);
    const sentText = sentTokens.map(t => t.text).join(" ");
    expect(sentText).toContain("Hello");
    expect(sentText).toContain(".");
  });

  it("finds question mark as sentence end", () => {
    const { tokens } = tokenizer.tokenize("How are you? Fine.");
    const end = findSentenceEnd(tokens, 0);
    const sentTokens = tokens.slice(0, end);
    expect(sentTokens.some(t => t.text === "?")).toBe(true);
  });

  it("finds exclamation mark as sentence end", () => {
    const { tokens } = tokenizer.tokenize("Wow! That's great.");
    const end = findSentenceEnd(tokens, 0);
    const sentTokens = tokens.slice(0, end);
    expect(sentTokens.some(t => t.text === "!")).toBe(true);
  });

  it("skips known abbreviations", () => {
    const { tokens } = tokenizer.tokenize("Dr. Smith is here. Welcome.");
    const end = findSentenceEnd(tokens, 0);
    // Should NOT break at "Dr." — should continue to "here."
    const sentTokens = tokens.slice(0, end);
    expect(sentTokens.some(t => t.text === "here")).toBe(true);
  });

  it("returns end of tokens when no boundary found", () => {
    const { tokens } = tokenizer.tokenize("Hello world");
    const end = findSentenceEnd(tokens, 0);
    expect(end).toBe(tokens.length);
  });

  it("handles empty token array from given start", () => {
    const { tokens } = tokenizer.tokenize("Hello");
    const end = findSentenceEnd(tokens, tokens.length);
    expect(end).toBe(tokens.length);
  });
});

describe("iterateSentences", () => {
  const tokenizer = new RegexTokenizer();

  it("iterates over multiple sentences", () => {
    const { tokens } = tokenizer.tokenize("First sentence. Second sentence. Third.");
    const sentences = [...iterateSentences(tokens)];
    expect(sentences.length).toBeGreaterThanOrEqual(2);
  });

  it("covers all tokens", () => {
    const { tokens } = tokenizer.tokenize("Hello world. How are you? Fine.");
    const sentences = [...iterateSentences(tokens)];

    // First sentence should start at 0
    expect(sentences[0]!.start).toBe(0);

    // Last sentence should end at tokens.length
    const lastSentence = sentences[sentences.length - 1]!;
    expect(lastSentence.end).toBe(tokens.length);
  });

  it("handles single sentence", () => {
    const { tokens } = tokenizer.tokenize("Just one sentence.");
    const sentences = [...iterateSentences(tokens)];
    expect(sentences).toHaveLength(1);
    expect(sentences[0]!.start).toBe(0);
    expect(sentences[0]!.end).toBe(tokens.length);
  });

  it("handles text with no sentence boundary", () => {
    const { tokens } = tokenizer.tokenize("No punctuation here");
    const sentences = [...iterateSentences(tokens)];
    expect(sentences).toHaveLength(1);
  });
});
