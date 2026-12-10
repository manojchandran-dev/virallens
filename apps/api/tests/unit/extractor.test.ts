import { describe, expect, it } from "vitest";
import { PdfExtractionError, PdfJsExtractor, itemsToLines } from "../../src/modules/processing/pdfExtractor.js";
import { buildPdf, simplePdf } from "../helpers/pdf.js";

const extractor = new PdfJsExtractor();

describe("PdfJsExtractor", () => {
  it("extracts text page by page with correct page numbers", async () => {
    const out = await extractor.extract(simplePdf("First page about apples", "Second page about oranges"));
    expect(out.info.pageCount).toBe(2);
    expect(out.pages[0]).toMatchObject({ pageNumber: 1 });
    expect(out.pages[0]!.text).toContain("apples");
    expect(out.pages[1]!.text).toContain("oranges");
    expect(out.pages[0]!.text).not.toContain("oranges");
  });

  it("keeps table rows as pipe-delimited lines", async () => {
    const pdf = buildPdf([
      [
        { x: 72, y: 700, text: "Item" }, { x: 300, y: 700, text: "Price" },
        { x: 72, y: 684, text: "Apple" }, { x: 300, y: 684, text: "1.20" },
      ],
    ]);
    const out = await extractor.extract(pdf);
    expect(out.pages[0]!.hasTable).toBe(true);
    expect(out.pages[0]!.text).toContain("Item | Price");
    expect(out.pages[0]!.text).toContain("Apple | 1.20");
  });

  it("rejects non-PDF bytes with a typed error", async () => {
    await expect(extractor.extract(Buffer.from("not a pdf at all"))).rejects.toBeInstanceOf(PdfExtractionError);
  });
});

describe("itemsToLines", () => {
  it("orders lines top-to-bottom and items left-to-right", () => {
    const { lines } = itemsToLines([
      { str: "world", x: 38, y: 100, width: 25 },
      { str: "Hello", x: 10, y: 100, width: 25 },
      { str: "Second line", x: 10, y: 80, width: 50 },
    ]);
    expect(lines).toEqual(["Hello world", "Second line"]);
  });
});
