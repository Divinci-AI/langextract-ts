/**
 * Mock language model for testing the extraction pipeline.
 */

import { BaseLanguageModel } from "../../src/core/base-model";
import type { InferOptions, ScoredOutput } from "../../src/core/types";

/**
 * A mock model that returns pre-configured responses.
 * Responses are cycled through in order.
 */
export class MockLanguageModel extends BaseLanguageModel {
  private responses: string[];
  private callIndex = 0;
  public readonly prompts: string[] = [];

  constructor(responses: string[]) {
    super();
    this.responses = responses;
  }

  async *infer(
    prompts: string[],
    _options?: InferOptions,
  ): AsyncGenerator<ScoredOutput[]> {
    for (const prompt of prompts) {
      this.prompts.push(prompt);
      const response = this.responses[this.callIndex % this.responses.length]!;
      this.callIndex++;
      yield [{ output: response, score: 1.0 }];
    }
  }
}
