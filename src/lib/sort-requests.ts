/**
 * Sort orders for the Active requests page. Each one is a stable sort on top
 * of "most urgent first", so rows that tie (same status, same date) stay in
 * urgency order.
 */
import { sortByUrgency, type UrgencyInput } from "@/lib/urgency";

// Newest first is the default (see the Active requests page).
export const SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  urgent: "Most urgent",
  needed: "Needed-by date",
  status: "Status",
  total: "Highest total",
} as const;

export type SortKey = keyof typeof SORTS;

export function isSortKey(s: string): s is SortKey {
  return s in SORTS;
}

// The order statuses go in when sorting by status: the approval steps first,
// then what's happening after approval.
const STATUS_ORDER = [
  "submitted",
  "awaiting_supervisor",
  "changes_requested",
  "approved",
  "ordered",
  "awaiting_proof",
  "return_requested",
];

type SortableRow = UrgencyInput & {
  display_status: string;
  submitted_at: string | null;
  needed_by: string | null;
  total_pence: number;
};

export function sortRequests<T extends SortableRow>(rows: T[], sort: SortKey, today: string, atRiskDays: number): T[] {
  const byUrgency = sortByUrgency(rows, today, atRiskDays);
  // Missing dates always go to the bottom.
  const date = (d: string | null, missing: string) => d ?? missing;
  switch (sort) {
    case "newest":
      return [...byUrgency].sort((a, b) => date(b.submitted_at, "").localeCompare(date(a.submitted_at, "")));
    case "oldest":
      return [...byUrgency].sort((a, b) => date(a.submitted_at, "9999").localeCompare(date(b.submitted_at, "9999")));
    case "needed":
      return [...byUrgency].sort((a, b) => date(a.needed_by, "9999").localeCompare(date(b.needed_by, "9999")));
    case "status": {
      // Any status not in the list goes last.
      const rank = (s: string) => (STATUS_ORDER.includes(s) ? STATUS_ORDER.indexOf(s) : STATUS_ORDER.length);
      return [...byUrgency].sort((a, b) => rank(a.display_status) - rank(b.display_status));
    }
    case "total":
      return [...byUrgency].sort((a, b) => b.total_pence - a.total_pence);
    default:
      return byUrgency;
  }
}
