import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CurrentMember } from "@/lib/auth";

/**
 * How many things are waiting for this person on the Approvals page.
 * Shown as the count next to "Approvals" in the sidebar.
 *
 * Team Principal: requests waiting for Team Principal Approval, claims
 * waiting for them, and return requests.
 * Supervisor: requests waiting for Supervisor Approval, approved requests to
 * order, claims waiting for them, and approved claims with a receipt to pay.
 * Nobody counts their own.
 */
export async function getApprovalCount(member: CurrentMember, seasonId: string): Promise<number> {
  if (!member.is_team_principal && !member.is_supervisor) return 0;
  const supabase = await createClient();

  const countRequests = async (statuses: ("submitted" | "awaiting_supervisor" | "approved" | "return_requested")[]) => {
    const { count } = await supabase
      .from("requests")
      .select("id", { count: "exact", head: true })
      .eq("season_id", seasonId)
      .in("status", statuses)
      .neq("requester_id", member.id);
    return count ?? 0;
  };
  const countClaims = async (status: "submitted" | "awaiting_supervisor" | "approved", needsReceipt = false) => {
    let q = supabase
      .from("reimbursement_claims")
      .select("id", { count: "exact", head: true })
      .eq("season_id", seasonId)
      .eq("status", status)
      .neq("claimant_id", member.id);
    if (needsReceipt) q = q.not("receipt_path", "is", null);
    const { count } = await q;
    return count ?? 0;
  };

  if (member.is_team_principal) {
    const [reqs, claims] = await Promise.all([countRequests(["submitted", "return_requested"]), countClaims("submitted")]);
    return reqs + claims;
  }
  const [reqs, toOrder, claims, toPay] = await Promise.all([
    countRequests(["awaiting_supervisor"]),
    // The supervisor orders their own requests too.
    supabase
      .from("requests")
      .select("id", { count: "exact", head: true })
      .eq("season_id", seasonId)
      .eq("status", "approved")
      .then((r) => r.count ?? 0),
    countClaims("awaiting_supervisor"),
    countClaims("approved", true),
  ]);
  return reqs + toOrder + claims + toPay;
}
