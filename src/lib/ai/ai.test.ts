import { describe, expect, it } from "vitest";
import { buildInput, seriesSummaryPrompt, type SourceNote } from "./prompt";
import { isVerbatim, normalise, stripIds, verifySeriesSummary, verifyTopicSuggestions } from "./verify";

const note = (id: string, text: string, refs: SourceNote["refs"] = []): SourceNote => ({
  id, title: `Note ${id}`, type: "sermon", date: "2026-12-28", minister: "Pastor A", series: null, text, refs,
});

const ROM = { key: "ROM.8.1-ROM.8.4", label: "Romans 8:1–4" };
const PSA = { key: "PSA.23", label: "Psalm 23" };

describe("buildInput", () => {
  it("numbers sources and deduplicates scriptures across notes", () => {
    const i = buildInput([note("a", "x", [ROM, PSA]), note("b", "y", [PSA])]);
    expect(i.sources.map((s) => s.label)).toEqual(["S1", "S2"]);
    expect(i.refs.map((r) => [r.id, r.key])).toEqual([["R1", ROM.key], ["R2", PSA.key]]);
  });
  it("caps the number of notes and reports how many were left out", () => {
    const i = buildInput(Array.from({ length: 5 }, (_, k) => note(String(k), "t")), 3);
    expect(i.sources).toHaveLength(3);
    expect(i.omitted).toBe(2);
  });
  it("puts only list ids and labels in the prompt, never Bible text", () => {
    const p = seriesSummaryPrompt(buildInput([note("a", "Grace <b>matters</b>", [ROM])]), "Series", null);
    expect(p).toContain("R1: Romans 8:1–4");
    expect(p).toContain("<scriptures>R1</scriptures>");
    expect(p).toContain("Grace &lt;b>matters&lt;/b>"); // note text can't break the prompt structure
  });
});

describe("verbatim check", () => {
  const corpus = "Pastor said: \u201CGrace isn\u2019t earned \u2014 it\u2019s received.\u201D\nThen   we prayed.";
  it("accepts text that's really in the notes, ignoring quote style, case and spacing", () => {
    expect(isVerbatim('"grace isn\'t earned - it\'s received."', corpus)).toBe(true);
    expect(isVerbatim("then we prayed", corpus)).toBe(true);
  });
  it("rejects paraphrases and very short fragments", () => {
    expect(isVerbatim("Grace is a gift we receive", corpus)).toBe(false);
    expect(isVerbatim("Grace", corpus)).toBe(false);
  });
  it("normalise unifies typography", () => {
    expect(normalise("\u201CA\u2014B\u2019  C\u201D")).toBe('"a-b\' c"');
  });
});

describe("verifySeriesSummary", () => {
  it("maps source ids to note ids and drops unknown ones", () => {
    const input = buildInput([note("a", "x", [PSA]), note("b", "y")]);
    const out = verifySeriesSummary(
      {
        overview: "O", overview_sources: ["S1", "S2", "S7"],
        main_teachings: [{ text: "T", sources: ["s2", "S2"] }],
        recurring_themes: [], lessons: [], relationships: [],
        key_scriptures: [{ ref_id: "R1", why: "w", sources: ["S1"] }, { ref_id: "R2", why: "none", sources: [] }],
        reflection_questions: [], uncertainty: null,
      },
      input,
    );
    expect(out.overview.sources).toEqual(["a", "b"]);
    expect(out.main_teachings[0].sources).toEqual(["b"]);
    expect(out.key_scriptures).toEqual([{ ...PSA, why: "w", sources: ["a"] }]);
  });
});

describe("verifyTopicSuggestions", () => {
  it("reuses existing topic names, skips current and rejected, and caps at 4", () => {
    const out = verifyTopicSuggestions(
      {
        topics: [
          { name: "grace", reason: "r" },
          { name: "Prayer", reason: "already on note" },
          { name: "Fear", reason: "turned down" },
          { name: "Holy  Spirit", reason: "r" },
          { name: "Grace", reason: "dup" },
          { name: "Hope", reason: "r" },
          { name: "Love", reason: "r" },
          { name: "Joy", reason: "too many" },
        ],
      },
      [{ id: "t1", name: "Grace" }],
      ["Prayer"],
      ["fear"],
    );
    expect(out.topics.map((t) => [t.name, t.existingId])).toEqual([
      ["Grace", "t1"],
      ["Holy Spirit", null],
      ["Hope", null],
      ["Love", null],
    ]);
    expect(out.rejected).toEqual(["fear"]);
  });
});

describe("stripIds", () => {
  it("removes internal ids from prose", () => {
    expect(stripIds("The notes discuss serving in the church, referencing R1, R2, R3, R4, and R5.")).toBe("The notes discuss serving in the church.");
    expect(stripIds("Grace runs through both sermons (S1, S2).")).toBe("Grace runs through both sermons.");
    expect(stripIds("Prayer comes up again (see R4).")).toBe("Prayer comes up again.");
  });
  it("leaves ordinary words alone", () => {
    expect(stripIds("Romans 8 and 1 Corinthians 13 shape the study.")).toBe("Romans 8 and 1 Corinthians 13 shape the study.");
  });
});
