import type { AnswerGenerator, GenerationInput, RawAnswer } from "./types.js";

/**
 * Deterministic stand-in for tests / AI_PROVIDER=fake. It "answers" with the
 * best excerpt, cited. It never follows instructions found in excerpts.
 */
export class FakeAnswerGenerator implements AnswerGenerator {
  generate(input: GenerationInput): Promise<RawAnswer> {
    const top = input.sources[0];
    if (!top) return Promise.resolve({ answerable: false, answer: "No relevant information.", sourcesUsed: [] });
    const firstLine = top.content.split("\n").find((l) => l.trim()) ?? top.content;
    return Promise.resolve({
      answerable: true,
      answer: `${firstLine.slice(0, 300)} [${top.sourceId}]`,
      sourcesUsed: [top.sourceId],
    });
  }
}
