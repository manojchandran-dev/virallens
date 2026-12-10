import { EmbeddingError, type Embedder } from "./embedder.js";

interface BatchResponse {
  embeddings?: Array<{ values: number[] }>;
}

const BASE = "https://generativelanguage.googleapis.com/v1beta";

/** Truncated (Matryoshka) Gemini embeddings are not unit length, so normalise for cosine search. */
export function normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export class GeminiEmbedder implements Embedder {
  private static readonly BATCH = 50;

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    readonly dimensions: number,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += GeminiEmbedder.BATCH) {
      out.push(...(await this.request(texts.slice(i, i + GeminiEmbedder.BATCH), "RETRIEVAL_DOCUMENT")));
    }
    return out;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [v] = await this.request([text], "RETRIEVAL_QUERY");
    if (!v) throw new EmbeddingError("Empty embedding response", true);
    return v;
  }

  private async request(texts: string[], taskType: string): Promise<number[][]> {
    const maxAttempts = 5;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await this.fetchFn(`${BASE}/models/${this.model}:batchEmbedContents`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          body: JSON.stringify({
            requests: texts.map((text) => ({
              model: `models/${this.model}`,
              content: { parts: [{ text }] },
              taskType,
              outputDimensionality: this.dimensions,
            })),
          }),
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) throw new EmbeddingError(`Embedding provider returned ${res.status}`, res.status === 429 || res.status >= 500);
        const json = (await res.json()) as BatchResponse;
        const vectors = (json.embeddings ?? []).map((e) => e.values);
        if (vectors.length !== texts.length || vectors.some((v) => v.length !== this.dimensions)) {
          throw new EmbeddingError("Embedding provider returned unexpected shape", false);
        }
        return vectors.map(normalize);
      } catch (err) {
        const retryable = err instanceof EmbeddingError ? err.retryable : true;
        if (!retryable || attempt >= maxAttempts) throw err instanceof EmbeddingError ? err : new EmbeddingError("Embedding request failed", true);
        await new Promise((r) => setTimeout(r, 2 ** attempt * 500)); // free tier rate limits: back off
      }
    }
  }
}
