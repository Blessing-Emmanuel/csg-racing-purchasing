import { describe, expect, it } from "vitest";
import { sortRequests } from "@/lib/sort-requests";

const row = (id: string, o: Partial<{ display_status: string; submitted_at: string | null; needed_by: string | null; total_pence: number }>) => ({
  id,
  status: o.display_status ?? "submitted",
  display_status: o.display_status ?? "submitted",
  submitted_at: o.submitted_at ?? null,
  needed_by: o.needed_by ?? null,
  total_pence: o.total_pence ?? 0,
  lead_time_days: null,
  expected_arrival: null,
});

const today = "2026-11-25";
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("sortRequests", () => {
  const rows = [
    row("a", { display_status: "approved", submitted_at: "2026-11-01T10:00:00Z", total_pence: 500 }),
    row("b", { display_status: "submitted", submitted_at: "2026-11-20T10:00:00Z", needed_by: "2026-12-20", total_pence: 9000 }),
    row("c", { display_status: "ordered", submitted_at: "2026-11-10T10:00:00Z", needed_by: "2026-12-01", total_pence: 100 }),
  ];

  it("sorts by submitted date both ways", () => {
    expect(ids(sortRequests(rows, "newest", today, 7))).toEqual(["b", "c", "a"]);
    expect(ids(sortRequests(rows, "oldest", today, 7))).toEqual(["a", "c", "b"]);
  });

  it("puts the soonest needed-by first and missing dates last", () => {
    expect(ids(sortRequests(rows, "needed", today, 7))).toEqual(["c", "b", "a"]);
  });

  it("groups by status in workflow order", () => {
    expect(ids(sortRequests(rows, "status", today, 7))).toEqual(["b", "a", "c"]);
  });

  it("sorts by highest total", () => {
    expect(ids(sortRequests(rows, "total", today, 7))).toEqual(["b", "a", "c"]);
  });
});
