/**
 * Request statuses as shown to people (spec §6 table). Pills always show
 * text, so colour is never the only signal.
 *
 * "Awaiting proof" isn't stored: it's an ordered request whose expected
 * arrival date has passed (the requests_view works it out the same way).
 */

export type DisplayStatus =
  | "draft"
  | "submitted"
  | "awaiting_supervisor"
  | "changes_requested"
  | "approved"
  | "ordered"
  | "awaiting_proof"
  | "delivered"
  | "rejected"
  | "cancelled"
  | "return_requested"
  | "returned";

export const STATUS: Record<DisplayStatus, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "pill s-draft" },
  submitted: { label: "Awaiting Team Principal Approval", pill: "pill s-progress" },
  awaiting_supervisor: { label: "Awaiting Supervisor Approval", pill: "pill s-progress" },
  changes_requested: { label: "Changes requested", pill: "pill s-changes" },
  approved: { label: "Approved", pill: "pill s-approved" },
  ordered: { label: "Ordered", pill: "pill s-ordered" },
  awaiting_proof: { label: "Awaiting proof", pill: "pill s-progress" },
  delivered: { label: "Delivered", pill: "pill s-delivered" },
  rejected: { label: "Rejected", pill: "pill s-rejected" },
  cancelled: { label: "Cancelled", pill: "pill s-closed" },
  return_requested: { label: "Return requested", pill: "pill s-progress" },
  returned: { label: "Returned", pill: "pill s-closed" },
};

/** Active statuses show on the dashboard; the rest are under Past requests. */
export const ACTIVE_STATUSES = [
  "draft",
  "submitted",
  "awaiting_supervisor",
  "changes_requested",
  "approved",
  "ordered",
  "return_requested",
] as const;
export const PAST_STATUSES = ["delivered", "rejected", "cancelled", "returned"] as const;

export function displayStatus(status: string, expectedArrival: string | null, today: string): DisplayStatus {
  if (status === "ordered" && expectedArrival && expectedArrival < today) return "awaiting_proof";
  return status as DisplayStatus;
}

export function statusLabel(s: string): string {
  return STATUS[s as DisplayStatus]?.label ?? s;
}
