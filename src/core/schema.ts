/**
 * Schema generation for structured LLM output.
 *
 * Generates JSON Schema from example extractions, used to constrain
 * LLM output format (e.g., Gemini's structured output mode).
 *
 * @module
 */

import type { Extraction } from "./data";
import { ATTRIBUTE_SUFFIX } from "./data";

/**
 * Generate a JSON Schema from example extractions.
 *
 * Analyzes the extraction classes and attribute keys from the provided
 * examples to build a schema that the LLM should follow.
 */
export function generateSchemaFromExamples(
  examples: Array<{ extractions: Extraction[] }>,
): Record<string, unknown> {
  // Collect all unique extraction classes and their attribute keys
  const classAttributes = new Map<string, Set<string>>();

  for (const example of examples) {
    for (const extraction of example.extractions) {
      if (!classAttributes.has(extraction.extractionClass)) {
        classAttributes.set(extraction.extractionClass, new Set());
      }
      if (extraction.attributes) {
        const attrSet = classAttributes.get(extraction.extractionClass)!;
        for (const key of Object.keys(extraction.attributes)) {
          attrSet.add(key);
        }
      }
    }
  }

  // Build JSON Schema for the extraction format
  const extractionProperties: Record<string, unknown> = {};

  for (const [className, attributes] of classAttributes) {
    // The extraction text field
    extractionProperties[className] = { type: "string" };

    // The attributes field (if any)
    if (attributes.size > 0) {
      const attrProperties: Record<string, unknown> = {};
      for (const attr of attributes) {
        attrProperties[attr] = {
          type: ["string", "number", "boolean", "null"],
        };
      }
      extractionProperties[`${className}${ATTRIBUTE_SUFFIX}`] = {
        type: "object",
        properties: attrProperties,
      };
    }
  }

  return {
    type: "object",
    properties: {
      extractions: {
        type: "array",
        items: {
          type: "object",
          properties: extractionProperties,
        },
      },
    },
    required: ["extractions"],
  };
}
