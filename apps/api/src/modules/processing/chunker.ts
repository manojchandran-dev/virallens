export interface PageText {
  pageNumber: number;
  text: string;
}

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  content: string;
  tokenCount: number;
  isTable: boolean;
}

export interface ChunkOptions {
  maxTokens: number;
  overlapTokens: number;
}

/** Rough estimate (≈4 chars/token); exact tokenisation is unnecessary for chunk sizing. */
export const estimateTokens = (s: string): number => Math.ceil(s.length / 4);

interface Unit {
  text: string;
  isTable: boolean;
}

const isTableLine = (line: string): boolean => line.includes(" | ");

/**
 * Splits page text into atomic units: paragraphs, with consecutive table rows
 * grouped together. Oversized units are split further (tables by row, keeping
 * the header row on every part; prose by sentence).
 */
function toUnits(pageText: string, maxChars: number): Unit[] {
  const units: Unit[] = [];
  for (const paragraph of pageText.split(/\n{2,}/)) {
    const lines = paragraph.split("\n").filter((l) => l.trim() !== "");
    let prose: string[] = [];
    let table: string[] = [];
    const flushProse = () => {
      if (prose.length) units.push(...splitProse(prose.join("\n"), maxChars));
      prose = [];
    };
    const flushTable = () => {
      if (table.length) units.push(...splitTable(table, maxChars));
      table = [];
    };
    for (const line of lines) {
      if (isTableLine(line)) {
        flushProse();
        table.push(line);
      } else {
        flushTable();
        prose.push(line);
      }
    }
    flushProse();
    flushTable();
  }
  return units;
}

function splitProse(text: string, maxChars: number): Unit[] {
  if (text.length <= maxChars) return [{ text, isTable: false }];
  const pieces = text.split(/(?<=[.!?])\s+|\n/).filter(Boolean);
  const out: Unit[] = [];
  let current = "";
  for (const piece of pieces) {
    // A single "sentence" longer than the limit is hard-split.
    for (let i = 0; i < piece.length; i += maxChars) {
      const part = piece.slice(i, i + maxChars);
      if (current && current.length + part.length + 1 > maxChars) {
        out.push({ text: current, isTable: false });
        current = part;
      } else {
        current = current ? `${current} ${part}` : part;
      }
    }
  }
  if (current) out.push({ text: current, isTable: false });
  return out;
}

function splitTable(rows: string[], maxChars: number): Unit[] {
  const whole = rows.join("\n");
  if (whole.length <= maxChars) return [{ text: whole, isTable: true }];
  const header = rows[0] ?? "";
  const out: Unit[] = [];
  let current: string[] = [header];
  let size = header.length;
  for (const row of rows.slice(1)) {
    if (current.length > 1 && size + row.length + 1 > maxChars) {
      out.push({ text: current.join("\n"), isTable: true });
      current = [header];
      size = header.length;
    }
    current.push(row.slice(0, maxChars));
    size += row.length + 1;
  }
  if (current.length > 1 || out.length === 0) out.push({ text: current.join("\n"), isTable: true });
  return out;
}

/**
 * Packs units into chunks of at most `maxTokens`. Chunks never span pages, so
 * every chunk maps to exactly one citable page number. Prose chunks carry a
 * small overlap from the previous chunk of the same page.
 */
export function chunkPages(pages: PageText[], opts: ChunkOptions): TextChunk[] {
  const maxChars = Math.max(200, opts.maxTokens * 4);
  const overlapChars = Math.max(0, opts.overlapTokens * 4);
  const chunks: TextChunk[] = [];

  for (const page of pages) {
    const units = toUnits(page.text, maxChars);
    let current: Unit[] = [];
    let size = 0;

    const emit = () => {
      if (!current.length) return;
      const content = current.map((u) => u.text).join("\n\n");
      chunks.push({
        chunkIndex: chunks.length,
        pageNumber: page.pageNumber,
        content,
        tokenCount: estimateTokens(content),
        isTable: current.every((u) => u.isTable),
      });
    };

    for (const unit of units) {
      if (current.length && size + unit.text.length + 2 > maxChars) {
        emit();
        // carry overlap: trailing prose units up to overlapChars
        const carried: Unit[] = [];
        let carriedSize = 0;
        for (let i = current.length - 1; i >= 0; i--) {
          const u = current[i]!;
          if (u.isTable || unit.isTable || carriedSize + u.text.length > overlapChars) break;
          carried.unshift(u);
          carriedSize += u.text.length + 2;
        }
        current = carried;
        size = carriedSize;
      }
      current.push(unit);
      size += unit.text.length + 2;
    }
    // Avoid emitting a final chunk that is only carried-over overlap.
    emit();
  }
  return chunks;
}
