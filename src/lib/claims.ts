/**
 * Reimbursement claim statuses as shown to people (spec §11):
 * Waiting for Team Principal, Waiting for supervisor, Approved to buy
 * (an "about to buy" claim approved before there's a receipt), Paid [date].
 */
import { formatShortDate } from "@/lib/format";

export function claimStatusLabel(status: string, hasReceipt: boolean, paidOn: string | null): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "submitted":
      return "Waiting for Team Principal";
    case "awaiting_supervisor":
      return "Waiting for supervisor";
    case "changes_requested":
      return "Changes requested";
    case "approved":
      return hasReceipt ? "Approved · waiting for payment" : "Approved to buy";
    case "paid":
      return paidOn ? `Paid ${formatShortDate(paidOn)}` : "Paid";
    case "rejected":
      return "Rejected";
    default:
      return status;
  }
}

export function claimPill(status: string): string {
  if (status === "paid") return "pill s-delivered";
  if (status === "approved") return "pill s-approved";
  if (status === "changes_requested") return "pill s-changes";
  if (status === "rejected") return "pill s-rejected";
  if (status === "draft") return "pill s-draft";
  return "pill s-progress";
}
