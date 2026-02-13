/**
 * Shared utility functions for LangExtract-TS.
 *
 * All utilities use only Web APIs for universal runtime compatibility.
 *
 * @module
 */

import { ConfigurationError } from "./errors";

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

/**
 * Simple counting semaphore for limiting concurrency.
 * Works in all JS runtimes (no Node.js APIs required).
 */
export class Semaphore {
  private permits: number;
  private waitQueue: Array<() => void> = [];

  constructor(permits: number) {
    if (permits < 1) {
      throw new Error("Semaphore permits must be >= 1");
    }
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    return new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
  }

  release(): void {
    const next = this.waitQueue.shift();
    if (next) {
      next();
    } else {
      this.permits++;
    }
  }
}

/**
 * Process items with bounded concurrency, yielding results in order.
 *
 * Unlike `Promise.all`, this limits the number of concurrent operations
 * while preserving input order in the output.
 */
export async function* mapConcurrent<T, R>(
  items: Iterable<T>,
  fn: (item: T) => Promise<R>,
  concurrency: number,
): AsyncGenerator<R> {
  const semaphore = new Semaphore(concurrency);
  const queue: Promise<R>[] = [];

  for (const item of items) {
    await semaphore.acquire();
    const promise = fn(item).finally(() => semaphore.release());
    queue.push(promise);
  }

  for (const promise of queue) {
    yield await promise;
  }
}

// ---------------------------------------------------------------------------
// Batching
// ---------------------------------------------------------------------------

/**
 * Split an iterable into batches of a given size.
 * Port of Python's `more_itertools.batched()`.
 */
export function* batched<T>(
  items: Iterable<T>,
  batchSize: number,
): Generator<T[]> {
  if (batchSize < 1) {
    throw new Error("Batch size must be >= 1");
  }

  let batch: T[] = [];
  for (const item of items) {
    batch.push(item);
    if (batch.length >= batchSize) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length > 0) {
    yield batch;
  }
}

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

/**
 * Get an environment variable, trying multiple names in order.
 * Returns the first found value, or undefined if none exist.
 *
 * Works in Node.js, Deno, and environments where `process.env` is available.
 * In Cloudflare Workers, environment variables are typically passed
 * via the provider config rather than process.env.
 */
export function getEnvVar(...names: string[]): string | undefined {
  // Check process.env (Node.js, Deno with --allow-env)
  if (typeof globalThis !== "undefined") {
    const proc = (globalThis as Record<string, unknown>).process as
      | { env?: Record<string, string | undefined> }
      | undefined;
    if (proc?.env) {
      for (const name of names) {
        const value = proc.env[name];
        if (value !== undefined && value !== "") {
          return value;
        }
      }
    }
  }
  return undefined;
}

/**
 * Require an environment variable. Throws if not found.
 */
export function requireEnvVar(...names: string[]): string {
  const value = getEnvVar(...names);
  if (value === undefined) {
    throw new ConfigurationError(
      `Required environment variable not found. Tried: ${names.join(", ")}`,
    );
  }
  return value;
}

// ---------------------------------------------------------------------------
// String helpers
// ---------------------------------------------------------------------------

/** Escape HTML entities for safe embedding in HTML output. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Collapse consecutive whitespace to single spaces and trim.
 * Used for sanitizing chunk text before prompting.
 */
export function sanitizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
