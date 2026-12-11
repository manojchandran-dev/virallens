import { z } from "zod";
import { Errors } from "../../shared/errors.js";
import { SYSTEM_PROMPT, buildUserTurn } from "./prompt.js";
import { TITLE_INSTRUCTION, type AnswerGenerator, type GenerationInput, type RawAnswer } from "./types.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

const output = z.object({
  answerable: z.boolean(),
  answer: z.string(),
  sources_used: z.array(z.string()).default([]),
});

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    answerable: { type: "BOOLEAN" },
    answer: { type: "STRING" },
    sources_used: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["answerable", "answer", "sources_used"],
};

const SYSTEM = `${SYSTEM_PROMPT.replace("7. Always respond by calling the submit_answer tool.", "7. Respond ONLY with JSON: {answerable, answer, sources_used}.")}`;

interface GenerateResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

export class GeminiAnswerGenerator implements AnswerGenerator {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly maxTokens: number,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async suggestTitle(question: string): Promise<string | null> {
    try {
      const res = await this.fetchFn(`${BASE}/models/${this.model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: TITLE_INSTRUCTION }] },
          contents: [{ role: "user", parts: [{ text: question.slice(0, 500) }] }],
          generationConfig: { maxOutputTokens: 32, temperature: 0 },
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as GenerateResponse;
      return json.candidates?.[0]?.content?.parts?.map((x) => x.text ?? "").join("") ?? null;
    } catch {
      return null;
    }
  }

  async generate(input: GenerationInput): Promise<RawAnswer> {
    const contents = [
      ...input.history.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.content }] })),
      { role: "user", parts: [{ text: buildUserTurn(input) }] },
    ];

    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents,
      generationConfig: { responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA, maxOutputTokens: this.maxTokens },
    });

    // Free-tier endpoints are occasionally overloaded or slow: short per-attempt timeout, retry transient failures.
    const maxAttempts = 3;
    let res: Response | undefined;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        res = await this.fetchFn(`${BASE}/models/${this.model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          body,
          signal: AbortSignal.timeout(20_000),
        });
        if (res.ok || (res.status !== 429 && res.status < 500)) break;
      } catch {
        res = undefined; // network error or timeout
      }
      if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, attempt * 1500));
    }
    if (!res) throw Errors.upstream("LLM_UNAVAILABLE", "The AI service is currently unavailable. Please try again.");
    if (!res.ok) {
      const limited = res.status === 429;
      throw Errors.upstream(limited ? "LLM_RATE_LIMITED" : "LLM_UNAVAILABLE", limited ? "The AI service is busy (free-tier rate limit). Please retry in a minute." : "The AI service is currently unavailable. Please try again.");
    }

    const json = (await res.json()) as GenerateResponse;
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    let parsed;
    try {
      parsed = output.safeParse(JSON.parse(text));
    } catch {
      throw Errors.upstream("LLM_BAD_RESPONSE", "The AI service returned an invalid response.");
    }
    if (!parsed.success) throw Errors.upstream("LLM_BAD_RESPONSE", "The AI service returned an invalid response.");
    return { answerable: parsed.data.answerable, answer: parsed.data.answer, sourcesUsed: parsed.data.sources_used };
  }
}
