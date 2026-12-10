import { createHash } from "node:crypto";

/** Port. The same model must embed documents and queries. */
export interface Embedder {
  readonly model: string;
  readonly dimensions: number;
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

export class EmbeddingError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

interface VoyageResponse {
  data: Array<{ index: number; embedding: number[] }>;
}

export class VoyageEmbedder implements Embedder {
  readonly dimensions: number;
  private static readonly BATCH = 64;

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    dimensions: number,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.dimensions = dimensions;
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += VoyageEmbedder.BATCH) {
      out.push(...(await this.request(texts.slice(i, i + VoyageEmbedder.BATCH), "document")));
    }
    return out;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vec] = await this.request([text], "query");
    if (!vec) throw new EmbeddingError("Empty embedding response", true);
    return vec;
  }

  private async request(input: string[], inputType: "document" | "query"): Promise<number[][]> {
    const maxAttempts = 4;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await this.fetchFn("https://api.voyageai.com/v1/embeddings", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
          body: JSON.stringify({ input, model: this.model, input_type: inputType, output_dimension: this.dimensions }),
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) {
          const retryable = res.status === 429 || res.status >= 500;
          throw new EmbeddingError(`Embedding provider returned ${res.status}`, retryable);
        }
        const json = (await res.json()) as VoyageResponse;
        const vectors = [...json.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
        if (vectors.length !== input.length || vectors.some((v) => v.length !== this.dimensions)) {
          throw new EmbeddingError("Embedding provider returned unexpected shape", false);
        }
        return vectors;
      } catch (err) {
        const retryable = err instanceof EmbeddingError ? err.retryable : true; // network/timeout
        if (!retryable || attempt >= maxAttempts) {
          throw err instanceof EmbeddingError ? err : new EmbeddingError("Embedding request failed", true);
        }
        await new Promise((r) => setTimeout(r, 2 ** attempt * 500));
      }
    }
  }
}

/**
 * Deterministic offline embedder (hashed bag-of-words). Used for tests and the
 * AI_PROVIDER=fake mode so the pipeline is runnable without API keys. Texts
 * sharing words get higher cosine similarity, which is enough to exercise
 * retrieval, versioning and isolation behaviour.
 */
export class FakeEmbedder implements Embedder {
  readonly model = "fake-hash-embedder";
  constructor(readonly dimensions = 1024) {}

  embedDocuments(texts: string[]): Promise<number[][]> {
    return Promise.resolve(texts.map((t) => this.embed(t)));
  }
  embedQuery(text: string): Promise<number[]> {
    return Promise.resolve(this.embed(text));
  }

  private embed(text: string): number[] {
    const vec = new Array<number>(this.dimensions).fill(0);
    for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
      const h = createHash("sha256").update(word).digest();
      const idx = h.readUInt32BE(0) % this.dimensions;
      vec[idx] = (vec[idx] ?? 0) + 1;
    }
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
    return vec.map((v) => v / norm);
  }
}
