/**
 * I/O utilities for LangExtract-TS.
 *
 * String-based JSONL encoding/decoding — no filesystem dependencies
 * for universal runtime compatibility.
 *
 * @module
 */

import type { AnnotatedDocument } from "./core/data";
import { annotatedDocumentToDict, dictToAnnotatedDocument } from "./data-lib";

/**
 * Encode annotated documents to a JSONL string.
 * Each line is a JSON-serialized document.
 */
export function encodeJsonl(documents: AnnotatedDocument[]): string {
  return documents
    .map(doc => JSON.stringify(annotatedDocumentToDict(doc)))
    .join("\n");
}

/**
 * Decode a JSONL string to annotated documents.
 */
export function decodeJsonl(jsonl: string): AnnotatedDocument[] {
  return jsonl
    .split("\n")
    .filter(line => line.trim().length > 0)
    .map(line => dictToAnnotatedDocument(JSON.parse(line) as Record<string, unknown>));
}
