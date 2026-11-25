import { describe, expect, it } from "vitest";
import { easterSunday, holidaysInMonth } from "@/lib/holidays";

const names = (month: string) => holidaysInMonth(month).map((h) => `${h.date} ${h.name}`);

describe("holidays", () => {
  it("works out Easter", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
  });

  it("finds Christmas, Chinese New Year, Ramadan and Hanukkah in 2026", () => {
    expect(names("2026-12")).toContain("2026-12-25 Christmas Day");
    expect(names("2026-12")).toContain("2026-12-05 Hanukkah begins");
    expect(names("2026-02")).toContain("2026-02-17 Chinese New Year");
    expect(names("2026-02")).toContain("2026-02-18 Ramadan begins");
    expect(names("2026-03")).toContain("2026-03-20 Eid al-Fitr");
    expect(names("2026-04")).toEqual(
      expect.arrayContaining(["2026-04-03 Good Friday", "2026-04-05 Easter Sunday", "2026-04-06 Easter Monday"]),
    );
  });
});
