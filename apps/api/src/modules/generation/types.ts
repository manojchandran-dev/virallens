export interface SourceExcerpt {
  /** Label shown to the model: S1, S2 … */
  sourceId: string;
  documentId: string;
  documentName: string;
  versionNumber: number;
  page: number;
  content: string;
}

export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface GenerationInput {
  question: string;
  history: HistoryTurn[];
  sources: SourceExcerpt[];
}

/** Raw model output, before server-side validation. */
export interface RawAnswer {
  answerable: boolean;
  answer: string;
  sourcesUsed: string[];
}

/** Port: Claude in production, deterministic fake for tests. */
export interface AnswerGenerator {
  generate(input: GenerationInput): Promise<RawAnswer>;
}

export const NOT_FOUND_ANSWER =
  "I couldn't find this in your uploaded documents. Try rephrasing the question or selecting different documents.";
