/**
 * Format handler for parsing LLM output.
 *
 * Handles JSON natively, with optional YAML support via `js-yaml`.
 *
 * Ported from Python's langextract.core.format_handler module.
 *
 * @module
 */

import type { FormatType } from "./types";
import { ParseError } from "../errors";

// ---------------------------------------------------------------------------
// YAML loader (lazy, optional)
// ---------------------------------------------------------------------------

let yamlLoad: ((input: string) => unknown) | null = null;

async function loadYaml(): Promise<(input: string) => unknown> {
  if (yamlLoad) return yamlLoad;
  try {
    const jsYaml = await import("js-yaml");
    yamlLoad = jsYaml.load as (input: string) => unknown;
    return yamlLoad;
  } catch {
    throw new ParseError(
      "YAML support requires the 'js-yaml' package. Install it with: npm install js-yaml",
    );
  }
}

// ---------------------------------------------------------------------------
// Output cleaning
// ---------------------------------------------------------------------------

/** Remove code fences and `<think>` tags from LLM output. */
export function cleanLlmOutput(text: string): string {
  let cleaned = text.trim();

  // Remove <think>...</think> blocks (some models include reasoning)
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // Remove code fences (```json ... ``` or ```yaml ... ```)
  const fenceMatch = cleaned.match(/^```(?:json|yaml|yml)?\s*\n?([\s\S]*?)\n?\s*```$/);
  if (fenceMatch) {
    cleaned = fenceMatch[1]!.trim();
  }

  return cleaned;
}

// ---------------------------------------------------------------------------
// Format handler
// ---------------------------------------------------------------------------

export interface FormatHandler {
  readonly formatType: FormatType;
  parseOutput(text: string): unknown;
  formatExtractionExample(extractions: unknown[]): string;
}

/**
 * JSON format handler. Parses LLM output as JSON.
 */
export class JsonFormatHandler implements FormatHandler {
  readonly formatType: FormatType = "json";

  parseOutput(text: string): unknown {
    const cleaned = cleanLlmOutput(text);

    // Try direct parse first
    try {
      return JSON.parse(cleaned);
    } catch {
      // Noop — try recovery
    }

    // Try to find JSON object or array in the text
    const objectMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]);
      } catch {
        // Noop
      }
    }

    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        return JSON.parse(arrayMatch[0]);
      } catch {
        // Noop
      }
    }

    throw new ParseError(`Failed to parse JSON from LLM output: ${cleaned.slice(0, 200)}`);
  }

  formatExtractionExample(extractions: unknown[]): string {
    return JSON.stringify({ extractions }, null, 2);
  }
}

/**
 * YAML format handler. Parses LLM output as YAML.
 * Requires the optional `js-yaml` package.
 */
export class YamlFormatHandler implements FormatHandler {
  readonly formatType: FormatType = "yaml";
  private loader: ((input: string) => unknown) | null = null;

  private async ensureLoader(): Promise<(input: string) => unknown> {
    if (this.loader) return this.loader;
    this.loader = await loadYaml();
    return this.loader;
  }

  parseOutput(text: string): unknown {
    const cleaned = cleanLlmOutput(text);

    // Synchronous attempt if loader is already loaded
    if (this.loader) {
      return this.parseYaml(cleaned);
    }

    // If loader not ready, try JSON fallback (YAML is a superset of JSON)
    try {
      return JSON.parse(cleaned);
    } catch {
      throw new ParseError(
        "YAML loader not initialized. Call initYaml() first, or use JSON format.",
      );
    }
  }

  /** Initialize the YAML loader. Must be called before parseOutput for YAML content. */
  async initYaml(): Promise<void> {
    await this.ensureLoader();
  }

  private parseYaml(text: string): unknown {
    try {
      return this.loader!(text);
    } catch (e) {
      throw new ParseError(
        `Failed to parse YAML from LLM output: ${text.slice(0, 200)}`,
        { cause: e instanceof Error ? e : undefined },
      );
    }
  }

  formatExtractionExample(extractions: unknown[]): string {
    // For YAML examples, we format as simple YAML-like text
    // This is used in prompts, so it doesn't need to be perfect YAML
    const lines: string[] = ["extractions:"];
    for (const ext of extractions) {
      const obj = ext as Record<string, unknown>;
      lines.push("  -");
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === "object" && value !== null) {
          lines.push(`    ${key}:`);
          for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            lines.push(`      ${k}: ${JSON.stringify(v)}`);
          }
        } else {
          lines.push(`    ${key}: ${JSON.stringify(value)}`);
        }
      }
    }
    return lines.join("\n");
  }
}

/**
 * Create a format handler for the given format type.
 */
export function createFormatHandler(formatType: FormatType): FormatHandler {
  switch (formatType) {
    case "json":
      return new JsonFormatHandler();
    case "yaml":
      return new YamlFormatHandler();
    default:
      throw new ParseError(`Unsupported format type: ${formatType}`);
  }
}
