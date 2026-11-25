import { describe, expect, it } from "vitest";
import { auditItem, csvField, describeAudit } from "@/lib/audit";

const base = { table_name: "requests", record_id: "x", ref: "R-017", field: null, old_value: null, new_value: null };

describe("audit descriptions", () => {
  it("describes field changes with old → new", () => {
    expect(describeAudit({ ...base, action: "update", field: "expected_arrival", old_value: "2026-11-20", new_value: "2026-11-24" })).toBe(
      "Changed request expected arrival: 2026-11-20 → 2026-11-24",
    );
  });

  it("keeps named actions as they are", () => {
    expect(describeAudit({ ...base, action: "Approved (Team Principal Approval)" })).toBe("Approved (Team Principal Approval)");
  });

  it("uses the reference as the item, or the kind of thing", () => {
    expect(auditItem({ ...base, action: "x" })).toBe("R-017");
    expect(auditItem({ ...base, ref: null, table_name: "members", action: "x" })).toBe("Member");
  });
});

describe("csvField", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("plain")).toBe("plain");
  });

  it("stops values being run as spreadsheet formulas", () => {
    expect(csvField("=SUM(A1)")).toBe("'=SUM(A1)");
  });
});
