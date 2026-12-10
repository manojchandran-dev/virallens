import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  hasTable: boolean;
}

export interface ExtractedPdf {
  pages: ExtractedPage[];
  info: { title?: string; author?: string; pageCount: number };
}

/** Port so an OCR-capable extractor can replace/augment this one later. */
export interface PdfExtractor {
  extract(data: Buffer): Promise<ExtractedPdf>;
}

export class PdfExtractionError extends Error {
  constructor(readonly code: "PDF_PARSE_FAILED" | "PDF_ENCRYPTED", message: string) {
    super(message);
  }
}

interface Item {
  str: string;
  x: number;
  y: number;
  width: number;
}

const LINE_TOLERANCE = 3; // PDF units

/**
 * Rebuilds reading-order lines from positioned text items. Large horizontal
 * gaps inside a line become " | " column separators, which preserves tables
 * as pipe-delimited rows (best effort; no ruling-line detection).
 */
export function itemsToLines(items: Item[]): { lines: string[]; hasTable: boolean } {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Item[][] = [];
  for (const item of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0]!.y - item.y) <= LINE_TOLERANCE) row.push(item);
    else rows.push([item]);
  }

  let hasTable = false;
  const lines = rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = "";
    let columns = 0;
    row.forEach((item, idx) => {
      if (idx === 0) {
        line = item.str.trim();
        return;
      }
      const prev = row[idx - 1]!;
      const charWidth = prev.width / Math.max(prev.str.length, 1) || 5;
      const gap = item.x - (prev.x + prev.width);
      if (gap > Math.max(4 * charWidth, 18)) {
        line += ` | ${item.str.trim()}`;
        columns++;
      } else if (gap > 0.2 * charWidth || (!prev.str.endsWith(" ") && !item.str.startsWith(" ") && gap > 0)) {
        line += ` ${item.str.trim()}`;
      } else {
        line += item.str;
      }
    });
    if (columns >= 1) hasTable = true;
    return line.trimEnd();
  });
  return { lines, hasTable };
}

export class PdfJsExtractor implements PdfExtractor {
  async extract(data: Buffer): Promise<ExtractedPdf> {
    let doc;
    try {
      doc = await getDocument({
        data: new Uint8Array(data),
        useSystemFonts: true,
        isEvalSupported: false,
        disableFontFace: true,
        verbosity: 0,
      }).promise;
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === "PasswordException") throw new PdfExtractionError("PDF_ENCRYPTED", "PDF is password protected");
      throw new PdfExtractionError("PDF_PARSE_FAILED", "PDF could not be parsed");
    }

    try {
      const pages: ExtractedPage[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        const items: Item[] = [];
        for (const it of content.items) {
          if (!("str" in it)) continue;
          items.push({ str: it.str, x: it.transform[4] as number, y: it.transform[5] as number, width: it.width });
        }
        const { lines, hasTable } = itemsToLines(items);
        pages.push({ pageNumber: n, text: lines.join("\n"), hasTable });
        page.cleanup();
      }
      const meta = await doc.getMetadata().catch(() => null);
      const info = (meta?.info ?? {}) as { Title?: string; Author?: string };
      return {
        pages,
        info: { title: info.Title || undefined, author: info.Author || undefined, pageCount: doc.numPages },
      };
    } catch {
      throw new PdfExtractionError("PDF_PARSE_FAILED", "PDF could not be parsed");
    } finally {
      await doc.destroy();
    }
  }
}
