import { describe, expect, it } from "vitest";
import { chunkPages } from "../../src/modules/processing/chunker.js";
import { normalizeText } from "../../src/modules/processing/normalize.js";

const opts = { maxTokens: 100, overlapTokens: 15 };

describe("chunkPages", () => {
  it("never mixes pages and keeps page numbers exact", () => {
    const chunks = chunkPages(
      [
        { pageNumber: 1, text: "Alpha paragraph on page one." },
        { pageNumber: 2, text: "Beta paragraph on page two." },
      ],
      opts,
    );
    expect(chunks.map((c) => c.pageNumber)).toEqual([1, 2]);
    expect(chunks[0]!.content).not.toContain("Beta");
  });

  it("assigns sequential chunk indexes across pages", () => {
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} talks about topic ${i}.`).join(" ");
    const chunks = chunkPages([{ pageNumber: 1, text: long }, { pageNumber: 2, text: long }], opts);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(chunks.map((_, i) => i));
  });

  it("respects the maximum size", () => {
    const long = Array.from({ length: 200 }, (_, i) => `Word${i}`).join(" ") + ".";
    for (const c of chunkPages([{ pageNumber: 1, text: long }], opts)) {
      expect(c.content.length).toBeLessThanOrEqual(100 * 4 + 50);
    }
  });

  it("keeps small tables intact and marks them", () => {
    const table = "Item | Price\nApple | 1.20\nPear | 2.00";
    const chunks = chunkPages([{ pageNumber: 3, text: `Intro text.\n\n${table}` }], opts);
    const t = chunks.find((c) => c.content.includes("Apple"))!;
    expect(t.content).toContain("Pear | 2.00");
  });

  it("repeats the header row when a large table is split", () => {
    const rows = Array.from({ length: 80 }, (_, i) => `Product${i} | ${i * 3} | in stock`);
    const chunks = chunkPages([{ pageNumber: 1, text: ["Name | Qty | State", ...rows].join("\n") }], opts);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.content.startsWith("Name | Qty | State")).toBe(true);
    expect(chunks.every((c) => c.isTable)).toBe(true);
  });

  it("returns nothing for empty input", () => {
    expect(chunkPages([{ pageNumber: 1, text: "" }], opts)).toEqual([]);
  });
});

describe("normalizeText", () => {
  it("rejoins hyphenated line breaks and collapses whitespace but keeps structure", () => {
    const out = normalizeText("The infor-\nmation   is\there.\n\n\n\nNew  paragraph\nCol A | Col B");
    expect(out).toBe("The information is here.\n\nNew paragraph\nCol A | Col B");
  });

  it("strips control characters", () => {
    expect(normalizeText("a\u0000b\u0007c")).toBe("abc");
  });
});
