import { describe, expect, it } from "vitest";
import { emailVariants } from "@/lib/form";

describe("emailVariants", () => {
  it("treats both uni domains as the same mailbox", () => {
    expect(emailVariants("a.student@city.ac.uk")).toEqual(["a.student@city.ac.uk", "a.student@citystgeorges.ac.uk"]);
    expect(emailVariants("a.student@citystgeorges.ac.uk")).toEqual([
      "a.student@city.ac.uk",
      "a.student@citystgeorges.ac.uk",
    ]);
  });

  it("leaves other addresses alone", () => {
    expect(emailVariants("someone@example.test")).toEqual(["someone@example.test"]);
    expect(emailVariants("someone@notcity.ac.uk")).toEqual(["someone@notcity.ac.uk"]);
  });
});

import { roleLabel } from "@/lib/format";

describe("roleLabel", () => {
  it("uses a job title when there is one", () => {
    expect(roleLabel({ role: "head", department_name: "Mechanical", title: "Chassis Lead" })).toBe("Chassis Lead");
    expect(roleLabel({ role: "head", department_name: "Mechanical" })).toBe("Mechanical Head");
  });
});
