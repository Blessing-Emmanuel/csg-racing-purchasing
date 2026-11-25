import { describe, expect, it } from "vitest";
import { avatarColour, initials } from "@/lib/avatar";

describe("initials", () => {
  it("uses the first and last names", () => {
    expect(initials("Test Admin")).toBe("TA");
    expect(initials("  alex  jordan   lee ")).toBe("AL");
  });
  it("copes with one name or none", () => {
    expect(initials("Sam")).toBe("S");
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
  });
});

describe("avatarColour", () => {
  it("gives every slot a different colour", () => {
    const colours = new Set(Array.from({ length: 500 }, (_, i) => avatarColour(i + 1)));
    expect(colours.size).toBe(500);
  });
});
