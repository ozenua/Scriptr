import { describe, expect, it } from "vitest";
import { TopicSuggestionsOut } from "./schema";
import { AiError, createJsonGenerator, extractJson, jsonInstructions } from "./structured";
import type { SummaryProvider } from "./summarizer";

const quiet = { log: { warn: () => {} } };
const fake = (name: string, reply: string | Error, enabled = true, maxChars = 10_000): SummaryProvider & { calls: number } => {
  const p = {
    name,
    maxChars,
    enabled,
    calls: 0,
    async complete() {
      p.calls++;
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  return p;
};
const good = JSON.stringify({ topics: [{ name: "Grace", reason: "The notes return to grace." }] });

describe("extractJson", () => {
  it("reads plain, fenced and chatty replies", () => {
    expect(extractJson(good)).toEqual(JSON.parse(good));
    expect(extractJson("```json\n" + good + "\n```")).toEqual(JSON.parse(good));
    expect(extractJson("Here you go:\n" + good + "\nHope that helps.")).toEqual(JSON.parse(good));
  });
  it("throws when there's no object", () => {
    expect(() => extractJson("no json here")).toThrow();
  });
});

describe("createJsonGenerator", () => {
  it("describes the schema to the model", () => {
    expect(jsonInstructions(TopicSuggestionsOut)).toContain('"topics"');
  });

  it("returns validated data from the first provider that works", async () => {
    const a = fake("gemini", good);
    const b = fake("cloudflare", good);
    const r = await createJsonGenerator([a, b], quiet)(TopicSuggestionsOut, "sys", "notes");
    expect(r).toEqual({ data: JSON.parse(good), model: "gemini" });
    expect(b.calls).toBe(0);
  });

  it("falls through on errors and on replies that don't match the schema", async () => {
    const failing = fake("gemini", new Error("429"));
    const wrong = fake("other", JSON.stringify({ topics: "grace" }));
    const ok = fake("cloudflare", good);
    const r = await createJsonGenerator([failing, wrong, ok], quiet)(TopicSuggestionsOut, "sys", "notes");
    expect(r.model).toBe("cloudflare");
  });

  it("skips disabled providers and ones too small for the input", async () => {
    const off = fake("gemini", good, false);
    const small = fake("cloudflare", good, true, 3);
    await expect(createJsonGenerator([off, small], quiet)(TopicSuggestionsOut, "sys", "long notes")).rejects.toThrow(/too long/);
    await expect(createJsonGenerator([off], quiet)(TopicSuggestionsOut, "sys", "notes")).rejects.toThrow(/isn't set up/);
  });

  it("gives a friendly error when every provider fails", async () => {
    const gen = createJsonGenerator([fake("gemini", "nope")], quiet);
    await expect(gen(TopicSuggestionsOut, "sys", "notes")).rejects.toBeInstanceOf(AiError);
  });
});
