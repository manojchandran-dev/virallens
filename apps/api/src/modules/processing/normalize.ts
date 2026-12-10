/**
 * Normalises extracted page text while keeping meaningful structure
 * (line breaks, paragraph gaps, pipe-delimited table rows).
 */
export function normalizeText(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/­/g, "") // soft hyphen
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, " ")
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2") // re-join words hyphenated across lines
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
