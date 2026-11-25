import "server-only";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/format";

/** One request as the lists (dashboard, approvals, past, calendar) show it. */
export type RequestRow = {
  id: string;
  ref: string | null;
  title: string;
  status: string;
  display_status: string;
  department_id: string | null;
  department_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  requester_id: string;
  requester_name: string;
  requester_role_label: string;
  requester_role: string;
  total_pence: number;
  budget_amount_pence: number;
  sponsor_amount_pence: number;
  refund_pence: number | null;
  sponsorship: string;
  needed_by: string | null;
  lead_time_days: number | null;
  expected_arrival: string | null;
  order_by: string | null;
  urgent: boolean;
  submitted_at: string | null;
  closed_at: string | null;
  changes_requested_stage: string | null;
  updated_at: string;
  item_count: number;
  item_names: string;
};

/** Every request in a season, with the joined names the lists need. */
export async function getSeasonRequests(seasonId: string): Promise<RequestRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("requests_view")
    .select("*, items:request_items(name, part_number)")
    .eq("season_id", seasonId)
    .order("created_at", { ascending: false });

  return (data ?? []).map((r) => ({
    id: r.id!,
    ref: r.ref,
    title: r.title ?? "",
    status: r.status!,
    display_status: r.display_status ?? r.status!,
    department_id: r.department_id,
    department_name: r.department_name,
    supplier_id: r.supplier_id,
    supplier_name: r.supplier_name,
    requester_id: r.requester_id!,
    requester_name: r.requester_name ?? "",
    requester_role: r.requester_role ?? "head",
    requester_role_label: roleLabel({ role: r.requester_role ?? "head", department_name: r.requester_department_name, title: r.requester_title }),
    total_pence: r.total_pence ?? 0,
    budget_amount_pence: r.budget_amount_pence ?? 0,
    sponsor_amount_pence: r.sponsor_amount_pence ?? 0,
    refund_pence: r.refund_pence,
    sponsorship: r.sponsorship ?? "none",
    needed_by: r.needed_by,
    lead_time_days: r.lead_time_days,
    expected_arrival: r.expected_arrival,
    order_by: r.order_by,
    urgent: r.urgent ?? false,
    submitted_at: r.submitted_at,
    closed_at: r.closed_at,
    changes_requested_stage: r.changes_requested_stage,
    updated_at: r.updated_at ?? "",
    item_count: r.items?.length ?? 0,
    item_names: (r.items ?? []).map((i) => `${i.name} ${i.part_number}`).join(" "),
  }));
}
