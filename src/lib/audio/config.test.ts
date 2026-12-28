import { describe, expect, it } from "vitest";
import { baseType, extFor, formatDuration, paragraphs, segmentPath } from "./config";

describe("audio config helpers", () => {
  it("maps recorder formats to file extensions", () => {
    expect(extFor("audio/webm;codecs=opus")).toBe("webm");
    expect(extFor("audio/mp4")).toBe("m4a");
    expect(extFor("audio/ogg;codecs=opus")).toBe("ogg");
    expect(baseType("audio/webm; codecs=opus")).toBe("audio/webm");
  });
  it("puts segments under the user's own folder", () => {
    expect(segmentPath("u1", "r1", 3, "audio/mp4")).toBe("u1/r1/3.m4a");
  });
  it("formats durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65_400)).toBe("1:05");
    expect(formatDuration(3_725_000)).toBe("1:02:05");
  });
  it("breaks a transcript into paragraphs of a few sentences", () => {
    const t = "One. Two? Three! Four. Five. Six. Seven";
    expect(paragraphs(t, 3)).toBe("One. Two? Three!\n\nFour. Five. Six.\n\nSeven");
    expect(paragraphs("   ")).toBe("");
  });
});
