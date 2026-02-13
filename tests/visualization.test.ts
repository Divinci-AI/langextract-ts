import { describe, it, expect } from "vitest";
import { visualize } from "../src/visualization";
import { createAnnotatedDocument, createExtraction } from "../src/core/data";

describe("visualize", () => {
  it("generates valid HTML for annotated document", () => {
    const doc = createAnnotatedDocument(
      "The patient takes Aspirin 81mg daily.",
      [
        createExtraction("medication", "Aspirin", {
          charInterval: { startPos: 18, endPos: 25 },
          alignmentStatus: "exact",
          attributes: { dosage: "81mg" },
        }),
      ],
      "doc-1",
    );

    const html = visualize(doc);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("LangExtract Visualization");
    expect(html).toContain("Aspirin");
    expect(html).toContain("medication");
    expect(html).toContain("data-idx=");
  });

  it("includes playback controls", () => {
    const doc = createAnnotatedDocument(
      "Hello world.",
      [createExtraction("test", "Hello", {
        charInterval: { startPos: 0, endPos: 5 },
      })],
    );

    const html = visualize(doc);
    expect(html).toContain("playBtn");
    expect(html).toContain("prevBtn");
    expect(html).toContain("nextBtn");
    expect(html).toContain("slider");
  });

  it("includes legend by default", () => {
    const doc = createAnnotatedDocument(
      "Hello world.",
      [createExtraction("greeting", "Hello", {
        charInterval: { startPos: 0, endPos: 5 },
      })],
    );

    const html = visualize(doc);
    expect(html).toContain("legend");
    expect(html).toContain("greeting");
  });

  it("hides legend when showLegend is false", () => {
    const doc = createAnnotatedDocument(
      "Hello world.",
      [createExtraction("test", "Hello", {
        charInterval: { startPos: 0, endPos: 5 },
      })],
    );

    const html = visualize(doc, { showLegend: false });
    expect(html).not.toContain('class="legend"');
  });

  it("uses custom title", () => {
    const doc = createAnnotatedDocument(
      "Hello.",
      [createExtraction("test", "Hello", {
        charInterval: { startPos: 0, endPos: 5 },
      })],
    );

    const html = visualize(doc, { title: "My Custom Title" });
    expect(html).toContain("My Custom Title");
  });

  it("handles empty extractions", () => {
    const doc = createAnnotatedDocument("Hello world.", []);
    const html = visualize(doc);
    expect(html).toContain("No extractions");
  });

  it("handles extractions without char intervals", () => {
    const doc = createAnnotatedDocument(
      "Hello.",
      [createExtraction("test", "Hello")], // no charInterval
    );
    const html = visualize(doc);
    expect(html).toContain("No extractions with source positions");
  });

  it("handles multiple extraction classes with different colors", () => {
    const doc = createAnnotatedDocument(
      "Romeo loves Juliet in Verona.",
      [
        createExtraction("character", "Romeo", {
          charInterval: { startPos: 0, endPos: 5 },
        }),
        createExtraction("location", "Verona", {
          charInterval: { startPos: 22, endPos: 28 },
        }),
      ],
    );

    const html = visualize(doc);
    // Should have two different background colors
    expect(html).toContain("#B3E5FC"); // first color
    expect(html).toContain("#C8E6C9"); // second color
  });

  it("escapes HTML in source text", () => {
    const doc = createAnnotatedDocument(
      "Use <script> tags carefully.",
      [createExtraction("warning", "script", {
        charInterval: { startPos: 5, endPos: 13 },
      })],
    );

    const html = visualize(doc);
    // The < and > in the source text should be escaped within the text window
    // (the span tag splits them, so they won't be contiguous)
    const textWindow = html.match(/id="textWindow">(.*?)<\/div>/s)?.[1] ?? "";
    expect(textWindow).toContain("&lt;");
    expect(textWindow).toContain("&gt;");
    // No raw <script> inside the text window
    expect(textWindow).not.toContain("<script>");
  });

  it("includes extraction data as JSON for playback", () => {
    const doc = createAnnotatedDocument(
      "Aspirin 81mg.",
      [createExtraction("medication", "Aspirin", {
        charInterval: { startPos: 0, endPos: 7 },
        attributes: { dosage: "81mg" },
      })],
    );

    const html = visualize(doc);
    expect(html).toContain("EXTRACTIONS");
    expect(html).toContain('"dosage"');
    expect(html).toContain('"81mg"');
  });

  it("includes LangExtract-TS attribution", () => {
    const doc = createAnnotatedDocument(
      "Test.",
      [createExtraction("t", "Test", { charInterval: { startPos: 0, endPos: 4 } })],
    );
    const html = visualize(doc);
    expect(html).toContain("LangExtract-TS");
    expect(html).toContain("Divinci-AI");
  });
});
