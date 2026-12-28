import { describe, expect, it, vi } from "vitest";
import { cleanText, createSummarizer, hashText, parseBullets, SummarizeError, type SummaryProvider } from "./summarizer";

const fake = (name: string, maxChars: number, impl: () => Promise<string>, enabled = true): SummaryProvider & { calls: number } => {
  const p = { name, maxChars, enabled, calls: 0, complete: async () => { p.calls++; return impl(); } };
  return p;
};
const quiet = { warn: vi.fn() };
const rateLimited = () => Promise.reject(Object.assign(new Error("Too Many Requests"), { status: 429 }));

describe("cleanText", () => {
  it("normalises whitespace and trims", () => {
    expect(cleanText("  Hello\u00A0\u00A0world \r\n\r\n\r\n\tNext  line  ")).toBe("Hello world\n\nNext line");
  });
  it("makes equivalent inputs hash the same", () => {
    expect(hashText(cleanText(" a  b "))).toBe(hashText(cleanText("a b")));
  });
});

describe("parseBullets", () => {
  it("strips markers and drops intro/outro lines", () => {
    expect(parseBullets("Here is a summary:\n- One\n* **Two:** detail\n3. Three\nHope this helps!")).toEqual(["One", "Two: detail", "Three"]);
  });
});

describe("createSummarizer", () => {
  it("falls back in order and skips providers whose limit the text exceeds", async () => {
    const a = fake("gemini", 2_000_000, rateLimited);
    const b = fake("groq", 10, () => Promise.resolve("- never"));
    const c = fake("cloudflare", 100, () => Promise.resolve("- From Cloudflare"));
    const r = await createSummarizer([a, b, c], { log: quiet })("x".repeat(50));
    expect(r).toEqual({ summary: "- From Cloudflare", provider: "cloudflare", cached: false });
    expect([a.calls, b.calls, c.calls]).toEqual([1, 0, 1]);
    expect(quiet.warn).toHaveBeenCalledWith(expect.stringContaining("gemini failed"));
  });

  it("serves repeat text from the cache without calling any provider", async () => {
    const a = fake("gemini", 1000, () => Promise.resolve("- Point"));
    const s = createSummarizer([a], { log: quiet });
    await s("Some  text");
    const again = await s("  Some text ");
    expect(again).toEqual({ summary: "- Point", provider: "gemini", cached: true });
    expect(a.calls).toBe(1);
  });

  it("skips disabled providers and treats empty output as a failure", async () => {
    const off = fake("gemini", 1000, () => Promise.resolve("- no"), false);
    const empty = fake("groq", 1000, () => Promise.resolve("  "));
    const ok = fake("cloudflare", 1000, () => Promise.resolve("- yes"));
    const r = await createSummarizer([off, empty, ok], { log: quiet })("text");
    expect(r.provider).toBe("cloudflare");
    expect(off.calls).toBe(0);
  });

  it("throws a friendly error when every eligible provider fails, and caches nothing", async () => {
    const a = fake("gemini", 1000, rateLimited);
    const s = createSummarizer([a], { log: quiet });
    await expect(s("text")).rejects.toThrow(/couldn't summarise this right now/);
    await expect(s("text")).rejects.toBeInstanceOf(SummarizeError);
    expect(a.calls).toBe(2);
  });

  it("rejects empty text, and text too long for every provider", async () => {
    const s = createSummarizer([fake("groq", 5, () => Promise.resolve("- x"))], { log: quiet });
    await expect(s("   ")).rejects.toMatchObject({ status: 400 });
    await expect(s("longer than five")).rejects.toMatchObject({ status: 413 });
  });

  it("evicts the oldest entries past the cache limit", async () => {
    const a = fake("gemini", 1000, () => Promise.resolve("- ok"));
    const cache = new Map<string, string>();
    const s = createSummarizer([a], { cache, cacheLimit: 2, log: quiet });
    await s("one"); await s("two"); await s("three");
    expect(cache.size).toBe(2);
    expect(cache.has(hashText("one"))).toBe(false);
  });
});
