import { describe, expect, it } from "vitest";
import { smallTalkReply } from "../../src/modules/conversations/smallTalk.js";

describe("smallTalkReply", () => {
  it.each(["ok", "OK!", "Hi", "hello there", "thanks", "Thank you!", "got it", "bye"])("answers %s locally", (q) => {
    expect(smallTalkReply(q)).toBeTruthy();
  });
  it.each(["ok what is the revenue", "hi, summarize the report", "thanks, now list the dates", "yes or no: is it signed?", "revenue in Q2", ""])("sends %j to retrieval", (q) => {
    expect(smallTalkReply(q)).toBeNull();
  });
});
