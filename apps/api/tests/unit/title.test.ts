import { describe, expect, it } from "vitest";
import { titleFromQuestion } from "../../src/modules/conversations/title.js";

describe("titleFromQuestion", () => {
  it("turns questions into short noun-phrase titles", () => {
    expect(titleFromQuestion("What are the key points of this document?")).toBe("Key points of this document");
    expect(titleFromQuestion("Can you please summarize the Q2 results?")).toBe("Summarize the Q2 results");
    expect(titleFromQuestion("What was Asia revenue in Q2?")).toBe("Asia revenue in Q2");
    expect(titleFromQuestion("Which region had the highest Q1 revenue?")).toBe("Region had the highest Q1 revenue");
  });
  it("keeps only the first clause", () => {
    expect(titleFromQuestion("List the important numbers and table values mentioned, with what each refers to.")).toBe("Important numbers and table values mentioned");
  });
  it("truncates on a word boundary", () => {
    const t = titleFromQuestion("Explain how the termination clause interacts with the indemnification obligations in section nine");
    expect(t.length).toBeLessThanOrEqual(49);
    expect(t.endsWith("…")).toBe(true);
  });
  it("falls back when nothing useful is left", () => {
    expect(titleFromQuestion("?")).toBe("New chat");
    expect(titleFromQuestion("What is")).toBe("New chat");
  });
});
