import { describe, expect, it } from "vitest";
import { countryOf, formatPhone, toE164 } from "./phone";

describe("phone numbers", () => {
  it("accepts international formats", () => {
    expect(toE164("+234 801 234 5678")).toBe("+2348012345678");
    expect(toE164("00234 801-234-5678")).toBe("+2348012345678");
    expect(toE164("+1 (301) 555-0142")).toBe("+13015550142");
  });
  it("reads local numbers using the user's own country", () => {
    expect(toE164("0801 234 5678", "NG")).toBe("+2348012345678");
    expect(toE164("(301) 555-0142", "US")).toBe("+13015550142");
    expect(toE164("0801 234 5678")).toBeNull(); // no country to go on
  });
  it("rejects junk", () => {
    expect(toE164("")).toBeNull();
    expect(toE164("12")).toBeNull();
    expect(toE164("call me")).toBeNull();
  });
  it("knows the country and pretty format", () => {
    expect(countryOf("+2348012345678")).toBe("NG");
    expect(formatPhone("+2348012345678")).toBe("+234 801 234 5678");
  });
});
