import { describe, expect, it } from "vitest";
import { calendarEvents, monthGrid, monthTitle, shiftMonth } from "@/lib/calendar";

describe("calendarEvents", () => {
  const today = "2026-11-14";
  const base = { id: "r", title: "Thing", needed_by: null, order_by: null, expected_arrival: null };

  it("shows order-by only until it's ordered", () => {
    const e = calendarEvents([{ ...base, status: "submitted", needed_by: "2026-12-02", order_by: "2026-11-25" }], today);
    expect(e.map((x) => x.kind)).toEqual(["order", "need"]);
    const o = calendarEvents([{ ...base, status: "ordered", needed_by: "2026-12-02", order_by: "2026-11-25", expected_arrival: "2026-11-30" }], today);
    expect(o.map((x) => x.kind)).toEqual(["arrive", "need"]);
  });

  it("turns a passed arrival into proof due", () => {
    const e = calendarEvents([{ ...base, status: "ordered", expected_arrival: "2026-11-12" }], today);
    expect(e).toEqual([{ date: "2026-11-12", kind: "proof", label: "Proof due: Thing", requestId: "r" }]);
  });

  it("leaves out drafts and closed requests", () => {
    expect(calendarEvents([{ ...base, status: "delivered", needed_by: "2026-11-20" }], today)).toEqual([]);
    expect(calendarEvents([{ ...base, status: "draft", needed_by: "2026-11-20" }], today)).toEqual([]);
  });
});

describe("month grid", () => {
  it("starts on the Monday before the 1st (November 2026 starts on a Sunday)", () => {
    const g = monthGrid("2026-11");
    expect(g[0]).toEqual({ date: "2026-10-26", inMonth: false });
    expect(g[6]).toEqual({ date: "2026-11-01", inMonth: true });
    expect(g.length).toBe(42);
  });

  it("drops a last week that's all next month", () => {
    expect(monthGrid("2027-02").length).toBe(35); // Feb 2027: 1st is a Monday
  });

  it("moves between months and names them", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthTitle("2026-11")).toBe("November 2026");
  });
});
