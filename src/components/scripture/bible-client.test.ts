import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Minimal in-memory localStorage (the tests run in Node). */
class MemoryStorage {
  private m = new Map<string, string>();
  quota = Infinity;
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) {
    const used = [...this.m.entries()].reduce((n, [a, b]) => (a === k ? n : n + a.length + b.length), 0);
    if (used + k.length + v.length > this.quota) throw new Error("QuotaExceededError");
    this.m.set(k, v);
  }
  removeItem(k: string) { this.m.delete(k); }
  keys() { return [...this.m.keys()]; }
}

const VERSIONS = { versions: [{ id: "BSB", abbreviation: "BSB", name: "Berean Standard Bible" }, { id: "KJV", abbreviation: "KJV", name: "King James" }], defaultId: "BSB" };
const passage = (refKey: string, bibleId = "BSB") => ({ refKey, reference: refKey, bibleId, abbreviation: bibleId, text: `text of ${refKey}`, copyright: null });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let store: MemoryStorage;
let fetchMock: ReturnType<typeof vi.fn>;

/** A fresh copy of the module, as after a page reload. */
const load = async () => {
  vi.resetModules();
  return import("./bible-client");
};

beforeEach(() => {
  store = new MemoryStorage();
  vi.stubGlobal("localStorage", store);
  fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith("/api/bible/versions")) return json(VERSIONS);
    const u = new URL(url, "http://x");
    return json(passage(u.searchParams.get("ref")!, u.searchParams.get("bible") ?? "BSB"));
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const passageCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).startsWith("/api/bible/passage")).length;

describe("bible-client cache", () => {
  it("serves a passage from storage after a reload, without the network", async () => {
    await (await load()).loadPassage("ROM.8.28", "KJV");
    expect(passageCalls()).toBe(1);
    const p = await (await load()).loadPassage("ROM.8.28", "KJV");
    expect(p.text).toBe("text of ROM.8.28");
    expect(passageCalls()).toBe(1);
  });

  it("keeps translations and references apart", async () => {
    const m = await load();
    await m.loadPassage("ROM.8.28", "KJV");
    await m.loadPassage("ROM.8.28", "BSB");
    await m.loadPassage("ROM.8.29", "KJV");
    expect(passageCalls()).toBe(3);
  });

  it("caches a passage with no translation under the current default id", async () => {
    await (await load()).loadPassage("JHN.3.16");
    expect(store.keys().some((k) => k.includes(encodeURIComponent("BSB|JHN.3.16")))).toBe(true);
    // The default moves to KJV: the old BSB copy must not be served.
    fetchMock.mockImplementation(async (url: string) => (url.startsWith("/api/bible/versions") ? json({ ...VERSIONS, defaultId: "KJV" }) : json(passage("JHN.3.16", "KJV"))));
    store.removeItem("scriptr:bible:versions:v2");
    const p = await (await load()).loadPassage("JHN.3.16");
    expect(p.bibleId).toBe("KJV");
  });

  it("doesn't cache error responses", async () => {
    fetchMock.mockImplementation(async (url: string) => (url.startsWith("/api/bible/versions") ? json(VERSIONS) : json({ error: "Not signed in" }, 401)));
    await expect((await load()).loadPassage("ROM.8.28", "KJV")).rejects.toThrow("Not signed in");
    expect(store.keys().filter((k) => k.includes(":passage:"))).toEqual([]);
  });

  it("doesn't cache a 200 that isn't a passage (a sign-in or portal page)", async () => {
    fetchMock.mockImplementation(async () => new Response("<html>Wi-Fi login</html>", { status: 200 }));
    await expect((await load()).loadPassage("ROM.8.28", "KJV")).rejects.toThrow("Couldn't load this passage.");
    expect(store.keys().filter((k) => k.includes(":passage:"))).toEqual([]);
  });

  it("ignores and deletes malformed or expired entries", async () => {
    const key = `scriptr:bible:passage:v2:${encodeURIComponent("KJV|ROM.8.28")}`;
    store.setItem(key, JSON.stringify({ value: passage("ROM.8.28", "KJV") })); // no "at"
    await (await load()).loadPassage("ROM.8.28", "KJV");
    expect(passageCalls()).toBe(1);

    store.setItem(key, JSON.stringify({ at: Date.now() - 31 * 24 * 60 * 60 * 1000, value: passage("ROM.8.28", "KJV") }));
    await (await load()).loadPassage("ROM.8.28", "KJV");
    expect(passageCalls()).toBe(2);

    store.setItem(key, "not json");
    await (await load()).loadPassage("ROM.8.28", "KJV");
    expect(passageCalls()).toBe(3);
  });

  it("deletes entries from older cache versions on load", async () => {
    store.setItem("scriptr:bible:passage:v1:KJV%7CROM.8.28", "{}");
    store.setItem("scriptr:bible:versions:v1", "{}");
    store.setItem("scriptr:draft:abc", "{}");
    await (await load()).loadVersions();
    expect(store.keys().some((k) => k.includes(":v1"))).toBe(false);
    expect(store.getItem("scriptr:draft:abc")).toBe("{}");
  });

  it("keeps at most 150 passages, dropping the oldest", async () => {
    const m = await load();
    for (let i = 1; i <= 160; i++) await m.loadPassage(`PSA.${i}.1`, "KJV");
    const keys = store.keys().filter((k) => k.includes(":passage:"));
    expect(keys.length).toBeLessThanOrEqual(150);
    expect(keys.some((k) => k.endsWith(encodeURIComponent("KJV|PSA.160.1")))).toBe(true);
  });

  it("makes room by dropping Bible entries, never drafts, when storage is full", async () => {
    store.setItem("scriptr:draft:abc", "x".repeat(200));
    const m = await load();
    for (let i = 1; i <= 20; i++) await m.loadPassage(`PSA.${i}.1`, "KJV");
    store.quota = [...store.keys()].reduce((n, k) => n + k.length + store.getItem(k)!.length, 0); // now full
    await m.loadPassage("PSA.99.1", "KJV");
    expect(store.getItem("scriptr:draft:abc")).toBe("x".repeat(200));
    expect(store.keys().some((k) => k.endsWith(encodeURIComponent("KJV|PSA.99.1")))).toBe(true);
  });
});
