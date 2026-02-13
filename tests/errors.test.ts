import { describe, it, expect } from "vitest";
import {
  LangExtractError,
  TokenizationError,
  ChunkingError,
  ParseError,
  AlignmentError,
  ProviderError,
  ProviderNotFoundError,
  ConfigurationError,
} from "../src/errors";

describe("errors", () => {
  it("LangExtractError is an Error", () => {
    const err = new LangExtractError("test");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("LangExtractError");
    expect(err.message).toBe("test");
  });

  it("TokenizationError extends LangExtractError", () => {
    const err = new TokenizationError("bad token");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("TokenizationError");
  });

  it("ChunkingError extends LangExtractError", () => {
    const err = new ChunkingError("bad chunk");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("ChunkingError");
  });

  it("ParseError extends LangExtractError", () => {
    const err = new ParseError("bad parse");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("ParseError");
  });

  it("AlignmentError extends LangExtractError", () => {
    const err = new AlignmentError("bad align");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("AlignmentError");
  });

  it("ProviderError includes provider name and status", () => {
    const err = new ProviderError("gemini", "rate limited", 429);
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("ProviderError");
    expect(err.provider).toBe("gemini");
    expect(err.statusCode).toBe(429);
    expect(err.message).toBe("[gemini] rate limited");
  });

  it("ProviderNotFoundError includes model ID", () => {
    const err = new ProviderNotFoundError("gpt-5-turbo");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("ProviderNotFoundError");
    expect(err.modelId).toBe("gpt-5-turbo");
    expect(err.message).toContain("gpt-5-turbo");
  });

  it("ConfigurationError extends LangExtractError", () => {
    const err = new ConfigurationError("missing API key");
    expect(err).toBeInstanceOf(LangExtractError);
    expect(err.name).toBe("ConfigurationError");
  });

  it("supports error cause via options", () => {
    const cause = new Error("root cause");
    const err = new LangExtractError("wrapped", { cause });
    expect(err.cause).toBe(cause);
  });
});
