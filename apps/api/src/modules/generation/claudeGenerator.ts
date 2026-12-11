import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { Errors } from "../../shared/errors.js";
import { SUBMIT_ANSWER_TOOL, SYSTEM_PROMPT, buildUserTurn } from "./prompt.js";
import { TITLE_INSTRUCTION, type AnswerGenerator, type GenerationInput, type RawAnswer } from "./types.js";

const toolInput = z.object({
  answerable: z.boolean(),
  answer: z.string(),
  sources_used: z.array(z.string()).default([]),
});

export class ClaudeAnswerGenerator implements AnswerGenerator {
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly maxTokens: number,
  ) {
    this.client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 2 });
  }

  async suggestTitle(question: string): Promise<string | null> {
    try {
      const r = await this.client.messages.create(
        { model: this.model, max_tokens: 32, system: TITLE_INSTRUCTION, messages: [{ role: "user", content: question.slice(0, 500) }] },
        { timeout: 8_000, maxRetries: 0 },
      );
      const t = r.content.find((b): b is Anthropic.TextBlock => b.type === "text");
      return t?.text ?? null;
    } catch {
      return null;
    }
  }

  async generate(input: GenerationInput): Promise<RawAnswer> {
    // Prior turns carry only question/answer text, never old excerpts.
    const messages: Anthropic.MessageParam[] = [
      ...input.history.map((t) => ({ role: t.role, content: t.content })),
      { role: "user" as const, content: buildUserTurn(input) },
    ];

    let response: Anthropic.Message;
    try {
      response = await this.client.messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        system: SYSTEM_PROMPT,
        messages,
        tools: [SUBMIT_ANSWER_TOOL],
        tool_choice: { type: "tool", name: SUBMIT_ANSWER_TOOL.name },
      });
    } catch {
      throw Errors.upstream("LLM_UNAVAILABLE", "The AI service is currently unavailable. Please try again.");
    }

    const block = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const parsed = toolInput.safeParse(block?.input);
    if (!parsed.success) throw Errors.upstream("LLM_BAD_RESPONSE", "The AI service returned an invalid response.");
    return { answerable: parsed.data.answerable, answer: parsed.data.answer, sourcesUsed: parsed.data.sources_used };
  }
}
