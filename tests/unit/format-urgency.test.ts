import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDate,
  formatLeadTime,
  formatPence,
  londonToday,
  parsePounds,
  roleLabel,
} from "@/lib/format";
import { keyDate, orderBy, orderByBadge, requestUrgency, sortByUrgency } from "@/lib/urgency";

describe("money", () => {
  it("formats pence as GBP", () => {
    expect(formatPence(123456)).toBe("£1,234.56");
    expect(formatPence(0)).toBe("£0.00");
    expect(formatPence(5)).toBe("£0.05");
  });

  it("parses what people type into pence", () => {
    expect(parsePounds("£1,234.56")).toBe(123456);
    expect(parsePounds("12")).toBe(1200);
    expect(parsePounds("2.5")).toBe(250);
    expect(parsePounds("0.99")).toBe(99);
    expect(parsePounds(" £4.95 ")).toBe(495);
    expect(parsePounds("")).toBeNull();
    expect(parsePounds("abc")).toBeNull();
    expect(parsePounds("1.234")).toBeNull();
    expect(parsePounds("-3")).toBeNull();
  });
});

describe("dates", () => {
  it("formats like 14 Nov 2026", () => {
    expect(formatDate("2026-11-14")).toBe("14 Nov 2026");
  });

  it("uses London's date, not UTC's", () => {
    // 23:30 UTC on 30 June is 00:30 on 1 July in London (BST).
    expect(londonToday(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    // In winter London is on UTC.
    expect(londonToday(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12-31");
  });

  it("adds days across month ends", () => {
    expect(addDays("2026-11-28", 7)).toBe("2026-12-05");
    expect(addDays("2026-12-02", -7)).toBe("2026-11-25");
  });

  it("shows lead times in weeks when it can", () => {
    expect(formatLeadTime(7)).toBe("1 week");
    expect(formatLeadTime(14)).toBe("2 weeks");
    expect(formatLeadTime(10)).toBe("10 days");
    expect(formatLeadTime(1)).toBe("1 day");
  });
});

describe("roles", () => {
  it("labels heads by department", () => {
    expect(roleLabel({ role: "head", department_name: "Electrical" })).toBe("Electrical Head");
    expect(roleLabel({ role: "team_principal" })).toBe("Team Principal");
    expect(roleLabel({ role: "supervisor" })).toBe("Supervisor");
  });
});

describe("urgency", () => {
  const today = "2026-11-14";
  const base = { status: "submitted", needed_by: null, lead_time_days: null, expected_arrival: null, urgent: false };

  it("order by is needed by minus lead time", () => {
    expect(orderBy("2026-12-02", 7)).toBe("2026-11-25");
    expect(orderBy("2026-12-02", null)).toBeNull();
  });

  it("late when arriving after it's needed", () => {
    expect(requestUrgency({ ...base, status: "ordered", needed_by: "2026-11-20", expected_arrival: "2026-11-24" }, today, 14)).toBe("late");
  });

  it("late when needed by has passed and it isn't delivered", () => {
    expect(requestUrgency({ ...base, needed_by: "2026-11-10" }, today, 14)).toBe("late");
    expect(requestUrgency({ ...base, status: "delivered", needed_by: "2026-11-10" }, today, 14)).toBe("on_track");
  });

  it("urgent when the Team Principal marked it", () => {
    expect(requestUrgency({ ...base, urgent: true, needed_by: "2027-01-30" }, today, 14)).toBe("urgent");
  });

  it("at risk when not ordered and order by is within the window", () => {
    const r = { ...base, needed_by: "2026-12-02", lead_time_days: 7 }; // order by 25 Nov, 11 days away
    expect(requestUrgency(r, today, 14)).toBe("at_risk");
    expect(requestUrgency(r, today, 7)).toBe("on_track");
    expect(requestUrgency({ ...r, status: "ordered" }, today, 14)).toBe("on_track");
  });

  it("sorts late, urgent, at risk, on track, then by date", () => {
    const rows = [
      { id: "on-track-later", ...base, needed_by: "2027-02-01" },
      { id: "on-track-sooner", ...base, needed_by: "2027-01-01" },
      { id: "at-risk", ...base, needed_by: "2026-12-02", lead_time_days: 7 },
      { id: "urgent", ...base, urgent: true },
      { id: "late", ...base, needed_by: "2026-11-01" },
      { id: "no-date", ...base },
    ];
    expect(sortByUrgency(rows, today, 14).map((r) => r.id)).toEqual([
      "late",
      "urgent",
      "at-risk",
      "on-track-sooner",
      "on-track-later",
      "no-date",
    ]);
  });

  it("key date is the earliest relevant date", () => {
    expect(keyDate({ ...base, needed_by: "2026-12-02", lead_time_days: 7 })).toBe("2026-11-25");
    expect(keyDate({ ...base, status: "ordered", needed_by: "2026-12-02", expected_arrival: "2026-11-30" })).toBe("2026-11-30");
  });

  it("badges to-buy order-by dates", () => {
    expect(orderByBadge("2026-11-10", today, 14)).toBe("u u-late");
    expect(orderByBadge("2026-11-25", today, 14)).toBe("u u-risk");
    expect(orderByBadge("2026-12-25", today, 14)).toBe("u");
  });
});
