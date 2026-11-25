/**
 * Urgency labels and sorting (spec §7).
 *
 *   Order by  = needed by − lead time
 *   Late      = expected arrival is after needed by, or needed by has passed
 *               and it isn't delivered
 *   Urgent    = set by hand by the Team Principal
 *   At risk   = not ordered yet, and the order-by date is within N days
 *   On track  = everything else
 *
 * Active lists sort late → urgent → at risk → on track, then by the earliest
 * key date. Dates are "YYYY-MM-DD" strings; `today` is London's date.
 */
import { addDays, daysBetween } from "@/lib/format";

export type Urgency = "late" | "urgent" | "at_risk" | "on_track";

export const URGENCY_LABEL: Record<Urgency, string> = {
  late: "Late",
  urgent: "Urgent",
  at_risk: "At risk",
  on_track: "On track",
};

export const URGENCY_CLASS: Record<Urgency, string> = {
  late: "u u-late",
  urgent: "u u-urgent",
  at_risk: "u u-risk",
  on_track: "u u-ok",
};

const RANK: Record<Urgency, number> = { late: 0, urgent: 1, at_risk: 2, on_track: 3 };

// Statuses where the order hasn't been placed yet.
const NOT_ORDERED = new Set(["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved"]);

export function orderBy(neededBy: string | null | undefined, leadTimeDays: number | null | undefined): string | null {
  if (!neededBy || leadTimeDays == null) return null;
  return addDays(neededBy, -leadTimeDays);
}

export type UrgencyInput = {
  status: string;
  needed_by: string | null;
  lead_time_days: number | null;
  expected_arrival: string | null;
  urgent?: boolean;
};

export function requestUrgency(r: UrgencyInput, today: string, atRiskDays: number): Urgency {
  const delivered = r.status === "delivered";
  if (r.expected_arrival && r.needed_by && r.expected_arrival > r.needed_by && !delivered) return "late";
  if (r.needed_by && r.needed_by < today && !delivered) return "late";
  if (r.urgent) return "urgent";
  const ob = orderBy(r.needed_by, r.lead_time_days);
  if (NOT_ORDERED.has(r.status) && ob && daysBetween(today, ob) <= atRiskDays) return "at_risk";
  return "on_track";
}

/** The date a request is sorted by: whichever of its dates comes first. */
export function keyDate(r: UrgencyInput): string | null {
  const dates = [
    NOT_ORDERED.has(r.status) ? orderBy(r.needed_by, r.lead_time_days) : null,
    r.needed_by,
    NOT_ORDERED.has(r.status) ? null : r.expected_arrival,
  ].filter((d): d is string => !!d);
  return dates.length ? dates.sort()[0] : null;
}

/** Sorts late → urgent → at risk → on track, then earliest key date (no date last). */
export function sortByUrgency<T extends UrgencyInput>(rows: T[], today: string, atRiskDays: number): T[] {
  return rows
    .map((row) => ({ row, u: RANK[requestUrgency(row, today, atRiskDays)], k: keyDate(row) ?? "9999-12-31" }))
    .sort((a, b) => a.u - b.u || a.k.localeCompare(b.k))
    .map((x) => x.row);
}

/** Badge for a to-buy item's order-by date: late if passed, at risk if within the window. */
export function orderByBadge(ob: string | null, today: string, atRiskDays: number): string {
  if (!ob) return "";
  if (ob < today) return "u u-late";
  if (daysBetween(today, ob) <= atRiskDays) return "u u-risk";
  return "u";
}
