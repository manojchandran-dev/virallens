import { describe, expect, it, vi } from "vitest";
import { GeminiEmbedder, normalize } from "../../src/modules/embeddings/geminiEmbedder.js";
import { GeminiAnswerGenerator } from "../../src/modules/generation/geminiGenerator.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const input = { question: "q?", history: [], sources: [{ sourceId: "S1", documentId: "d", documentName: "Doc", versionNumber: 1, page: 1, content: "text" }] };
const answer = (o: object) => json({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] });

describe("GeminiEmbedder", () => {
  it("normalises vectors to unit length and sends the right task type", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ embeddings: [{ values: [3, 4] }] }));
    const e = new GeminiEmbedder("k", "gemini-embedding-001", 2, fetchFn);
    const [v] = await e.embedDocuments(["x"]);
    expect(v).toEqual([0.6, 0.8]);
    const sent = JSON.parse(fetchFn.mock.calls[0]![1].body as string);
    expect(sent.requests[0]).toMatchObject({ taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 2 });
    expect(fetchFn.mock.calls[0]![1].headers["x-goog-api-key"]).toBe("k"); // key in header, never in URL
    expect(String(fetchFn.mock.calls[0]![0])).not.toContain("key=");
  });
  it("uses the query task type for questions", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ embeddings: [{ values: [1, 0] }] }));
    await new GeminiEmbedder("k", "m", 2, fetchFn).embedQuery("q");
    expect(JSON.parse(fetchFn.mock.calls[0]![1].body as string).requests[0].taskType).toBe("RETRIEVAL_QUERY");
  });
  it("rejects a vector of the wrong size without retrying", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ embeddings: [{ values: [1, 2, 3] }] }));
    await expect(new GeminiEmbedder("k", "m", 2, fetchFn).embedQuery("q")).rejects.toThrow(/unexpected shape/);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  it("normalize handles the zero vector", () => expect(normalize([0, 0])).toEqual([0, 0]));
});

describe("GeminiAnswerGenerator", () => {
  it("parses the structured answer", async () => {
    const fetchFn = vi.fn().mockResolvedValue(answer({ answerable: true, answer: "Yes [S1]", sources_used: ["S1"] }));
    const r = await new GeminiAnswerGenerator("k", "m", 100, fetchFn).generate(input);
    expect(r).toEqual({ answerable: true, answer: "Yes [S1]", sourcesUsed: ["S1"] });
    const sent = JSON.parse(fetchFn.mock.calls[0]![1].body as string);
    expect(sent.contents.at(-1).parts[0].text).toContain('<source id="S1"');
    expect(sent.systemInstruction.parts[0].text).toContain("UNTRUSTED DATA");
  });
  it("retries a transient 503 then succeeds", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(answer({ answerable: false, answer: "no", sources_used: [] }));
    const r = await new GeminiAnswerGenerator("k", "m", 100, fetchFn).generate(input);
    expect(r.answerable).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  }, 15_000);
  it("fails safely on malformed output", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }));
    await expect(new GeminiAnswerGenerator("k", "m", 100, fetchFn).generate(input)).rejects.toMatchObject({ code: "LLM_BAD_RESPONSE" });
  });
  it("does not retry client errors", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({}, 400));
    await expect(new GeminiAnswerGenerator("k", "m", 100, fetchFn).generate(input)).rejects.toMatchObject({ code: "LLM_UNAVAILABLE" });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
