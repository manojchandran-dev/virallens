const LEAD_INS: RegExp[] = [
  /^(hi|hello|hey)[,!.\s]+/i,
  /^(please|kindly)[,\s]+/i,
  /^(can|could|would|will) you (please )?/i,
  /^(i (want|need|would like) (you )?to |i'd like (you )?to )/i,
  /^(tell|show|give) me\s+(about\s+)?/i,
  /^(what|who|where|when)\s+(is|are|was|were)\s+(the\s+)?/i,
  /^(what|which)\s+/i,
  /^(list|find|extract|explain|describe)\s+(me\s+)?(all\s+)?(the\s+)?/i,
];

const MAX_LEN = 48;

/**
 * Short, readable conversation title derived from the first question
 * ("What are the key points of this document?" -> "Key points of this document").
 * Pure and deterministic: no model call, no extra latency/cost, nothing sent anywhere.
 */
export function titleFromQuestion(question: string, fallback = "New chat"): string {
  let t = question.replace(/\s+/g, " ").trim();
  // First sentence/clause only.
  t = t.split(/[?!.;:]\s|,\s/)[0] ?? t;
  for (let i = 0; i < 2; i += 1) for (const re of LEAD_INS) t = t.replace(re, "");
  t = t.replace(/[?!.,;:\s]+$/, "").trim();
  if (t.length < 3) return fallback;
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t.length <= MAX_LEN) return t;
  const cut = t.slice(0, MAX_LEN);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
