/**
 * Serialization helpers for LangExtract-TS.
 *
 * Converts between runtime objects and plain dictionaries
 * for JSON serialization.
 *
 * Ported from Python's langextract.data_lib module.
 *
 * @module
 */

import type { Extraction, AnnotatedDocument } from "./core/data";
import type { AlignmentStatus, CharInterval, TokenInterval } from "./core/types";

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

export function extractionToDict(ext: Extraction): Record<string, unknown> {
  const dict: Record<string, unknown> = {
    extractionClass: ext.extractionClass,
    text: ext.text,
  };

  if (ext.charInterval) {
    dict.charInterval = { ...ext.charInterval };
  }
  if (ext.tokenInterval) {
    dict.tokenInterval = { ...ext.tokenInterval };
  }
  if (ext.alignmentStatus) {
    dict.alignmentStatus = ext.alignmentStatus;
  }
  if (ext.extractionIndex !== undefined) {
    dict.extractionIndex = ext.extractionIndex;
  }
  if (ext.groupIndex !== undefined) {
    dict.groupIndex = ext.groupIndex;
  }
  if (ext.description) {
    dict.description = ext.description;
  }
  if (ext.attributes) {
    dict.attributes = { ...ext.attributes };
  }

  return dict;
}

export function annotatedDocumentToDict(
  doc: AnnotatedDocument,
): Record<string, unknown> {
  const dict: Record<string, unknown> = {};

  if (doc.id) dict.id = doc.id;
  if (doc.text) dict.text = doc.text;
  if (doc.context) dict.context = doc.context;
  if (doc.extractions) {
    dict.extractions = doc.extractions.map(extractionToDict);
  }

  return dict;
}

// ---------------------------------------------------------------------------
// Deserialization
// ---------------------------------------------------------------------------

export function dictToExtraction(dict: Record<string, unknown>): Extraction {
  const ext: Extraction = {
    extractionClass: dict.extractionClass as string,
    text: dict.text as string,
  };

  if (dict.charInterval) {
    const ci = dict.charInterval as Record<string, number>;
    ext.charInterval = { startPos: ci.startPos!, endPos: ci.endPos! };
  }
  if (dict.tokenInterval) {
    const ti = dict.tokenInterval as Record<string, number>;
    ext.tokenInterval = { start: ti.start!, end: ti.end! };
  }
  if (dict.alignmentStatus) {
    ext.alignmentStatus = dict.alignmentStatus as AlignmentStatus;
  }
  if (dict.extractionIndex !== undefined) {
    ext.extractionIndex = dict.extractionIndex as number;
  }
  if (dict.groupIndex !== undefined) {
    ext.groupIndex = dict.groupIndex as number;
  }
  if (dict.description) {
    ext.description = dict.description as string;
  }
  if (dict.attributes) {
    ext.attributes = dict.attributes as Record<string, string | string[] | number | boolean | null>;
  }

  return ext;
}

export function dictToAnnotatedDocument(
  dict: Record<string, unknown>,
): AnnotatedDocument {
  const doc: AnnotatedDocument = {};

  if (dict.id) doc.id = dict.id as string;
  if (dict.text) doc.text = dict.text as string;
  if (dict.context) doc.context = dict.context as string;
  if (dict.extractions && Array.isArray(dict.extractions)) {
    doc.extractions = (dict.extractions as Record<string, unknown>[]).map(dictToExtraction);
  }

  return doc;
}
