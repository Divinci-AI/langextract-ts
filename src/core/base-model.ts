/**
 * Abstract base class for LLM providers.
 *
 * All providers must implement the `infer()` method which processes
 * prompts and returns scored outputs.
 *
 * @module
 */

import type {
  Constraint,
  FormatType,
  InferOptions,
  ScoredOutput,
} from "./types";
import { DEFAULT_CONSTRAINT } from "./types";

/**
 * Abstract base class for language model providers.
 *
 * Implementations must override `infer()` to process prompts via their
 * specific API. The base class provides `inferBatch()` as a convenience
 * wrapper and schema management.
 */
export abstract class BaseLanguageModel {
  protected constraint: Constraint;
  protected formatType: FormatType;
  protected schema: unknown | null = null;

  constructor(options?: { constraint?: Constraint; formatType?: FormatType }) {
    this.constraint = options?.constraint ?? DEFAULT_CONSTRAINT;
    this.formatType = options?.formatType ?? "json";
  }

  /**
   * Run inference on a batch of prompts.
   *
   * Yields one `ScoredOutput[]` per prompt. Implementations should
   * respect the `signal` option for cancellation.
   */
  abstract infer(
    prompts: string[],
    options?: InferOptions,
  ): AsyncGenerator<ScoredOutput[], void, unknown>;

  /**
   * Convenience: collect all infer results into an array.
   */
  async inferBatch(
    prompts: string[],
    options?: InferOptions,
  ): Promise<ScoredOutput[][]> {
    const results: ScoredOutput[][] = [];
    for await (const result of this.infer(prompts, options)) {
      results.push(result);
    }
    return results;
  }

  /**
   * Apply a schema constraint for structured output.
   * Provider-specific interpretation.
   */
  applySchema(schema: unknown): void {
    this.schema = schema;
  }

  /** Get the current format type. */
  getFormatType(): FormatType {
    return this.formatType;
  }
}
