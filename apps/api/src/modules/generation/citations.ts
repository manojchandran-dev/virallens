import type { CitationDto } from "@virallens/contracts";
import { NOT_FOUND_ANSWER, type RawAnswer, type SourceExcerpt } from "./types.js";

export interface FinalAnswer {
  answerable: boolean;
  answer: string;
  citations: CitationDto[];
}

const MARKER = /\[(S\d+)\]/g;
const SNIPPET_LENGTH = 280;

const snippetOf = (text: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > SNIPPET_LENGTH ? `${flat.slice(0, SNIPPET_LENGTH - 1)}…` : flat;
};

/**
 * Turns the model's raw output into a trustworthy answer:
 *  - citations come only from sources that were really retrieved
 *    (unknown ids are dropped, so the model cannot fabricate a citation)
 *  - markers pointing at unknown ids are stripped from the text
 *  - an "answerable" response with no valid citation is downgraded to not-found
 */
export function finalizeAnswer(raw: RawAnswer, sources: SourceExcerpt[]): FinalAnswer {
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  const cleaned = raw.answer.replace(MARKER, (m, id: string) => (byId.has(id) ? m : "")).replace(/ {2,}/g, " ").trim();

  const used = new Set<string>();
  for (const id of raw.sourcesUsed) if (byId.has(id)) used.add(id);
  for (const match of cleaned.matchAll(MARKER)) if (byId.has(match[1]!)) used.add(match[1]!);

  if (!raw.answerable || used.size === 0) {
    return { answerable: false, answer: raw.answerable ? NOT_FOUND_ANSWER : cleaned || NOT_FOUND_ANSWER, citations: [] };
  }

  const citations: CitationDto[] = [...used]
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((id) => {
      const s = byId.get(id)!;
      return {
        sourceId: s.sourceId,
        documentId: s.documentId,
        documentName: s.documentName,
        versionNumber: s.versionNumber,
        page: s.page,
        snippet: snippetOf(s.content),
        available: true,
      };
    });
  return { answerable: true, answer: cleaned, citations };
}
