import { describe, expect, it } from "vitest";
import { cleanForWeb } from "./clean";

describe("cleanForWeb", () => {
  it("drops marks the web editor doesn't know but keeps the text and known marks", () => {
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "All glory", marks: [{ type: "textStyle", attrs: { color: "#000" } }, { type: "bold" }] }] }] };
    expect(cleanForWeb(doc)).toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "All glory", marks: [{ type: "bold" }] }] }] });
  });
  it("keeps the text of unknown nodes and removes empty ones", () => {
    const doc = { type: "doc", content: [{ type: "image", attrs: { src: "x" } }, { type: "callout", content: [{ type: "text", text: "Hi" }] }, { type: "horizontalRule" }] };
    expect(cleanForWeb(doc).content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }, { type: "horizontalRule" }]);
  });
  it("never returns an empty document", () => {
    expect(cleanForWeb(null).content).toEqual([{ type: "paragraph" }]);
  });
});
