import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parse } from "../../src/http/middleware.js";

describe("parse", () => {
  const schema = z.object({ q: z.string().optional(), nested: z.object({ a: z.string() }).optional() });
  it("accepts ordinary text", () => expect(parse(schema, { q: "hello" })).toEqual({ q: "hello" }));
  it("rejects NUL characters anywhere in the input", () => {
    expect(() => parse(schema, { q: "a\u0000b" })).toThrow();
    expect(() => parse(schema, { nested: { a: "x\u0000" } })).toThrow();
  });
});
