import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSeason } from "@/lib/season";
import { getDepartments, getSettings } from "@/lib/settings";
import { claimsAsMoney, remaining, summariseMoney } from "@/lib/money";
import { londonToday, penceToInput } from "@/lib/format";
import type { CurrentMember } from "@/lib/auth";
import type { DraftForm, FormContext } from "./draft";
import { isCurrency } from "@/lib/fx";

/**
 * Everything the request form needs: departments, suppliers (with what each
 * sponsor has left), each department's remaining budget, and the request
 * itself when editing.
 */
export async function loadFormContext(me: CurrentMember, requestId: string | null): Promise<FormContext> {
  const supabase = await createClient();
  const [season, departments, settings] = await Promise.all([getCurrentSeason(), getDepartments(), getSettings()]);

  const [{ data: suppliers }, { data: seasonRequests }, { data: budgets }, { data: funds }, { data: claims }] = await Promise.all([
    supabase.from("suppliers").select("id, name, is_sponsor, default_sponsorship, default_discount_percent").order("name"),
    supabase
      .from("requests")
      .select("id, status, department_id, total_pence, budget_amount_pence, refund_pence")
      .eq("season_id", season.id),
    supabase.from("budgets").select("department_id, amount_pence").eq("season_id", season.id),
    supabase.from("sponsor_funds").select("amount_pence").eq("season_id", season.id),
    supabase
      .from("reimbursement_claims")
      .select("status, department_id, price_pence, price_includes_vat, receipt_path")
      .eq("season_id", season.id),
  ]);

  // What each sponsor has left, not counting this request.
  const sponsorLeft: Record<string, number> = {};
  await Promise.all(
    (suppliers ?? [])
      .filter((s) => s.is_sponsor)
      .map(async (s) => {
        const { data } = await supabase.rpc("sponsor_balance", {
          p_supplier_id: s.id,
          p_season_id: season.id,
          p_exclude_request: requestId ?? undefined,
        });
        sponsorLeft[s.id] = Number(data ?? 0);
      }),
  );

  // Each department's remaining budget now, not counting this request.
  // Reimbursement claims count too, the same as on the dashboard.
  const others = [
    ...(seasonRequests ?? []).filter((r) => r.id !== requestId),
    ...claimsAsMoney(claims ?? [], settings.vat_rate_percent),
  ];
  const deptRemaining: Record<string, number | null> = {};
  for (const d of departments) {
    const budget = budgets?.find((b) => b.department_id === d.id)?.amount_pence ?? null;
    deptRemaining[d.id] = remaining(
      summariseMoney(others, { departmentId: d.id, departmentBudget: budget, allBudgets: 0, sponsorMoney: 0 }),
    );
  }

  // The team's current balance (all budgets plus sponsor money, minus what's
  // been spent), not counting this request. Shown for departments with no
  // budget of their own.
  const allBudgets = (budgets ?? []).reduce((n, b) => n + b.amount_pence, 0);
  const sponsorMoney = (funds ?? []).reduce((n, f) => n + f.amount_pence, 0);
  const teamRemaining = remaining(summariseMoney(others, { departmentId: null, departmentBudget: null, allBudgets, sponsorMoney }));

  return {
    departments,
    teamRemaining,
    suppliers: (suppliers ?? []).map((s) => ({
      ...s,
      default_discount_percent: s.default_discount_percent == null ? null : Number(s.default_discount_percent),
      sponsorLeft: s.is_sponsor ? (sponsorLeft[s.id] ?? 0) : null,
    })),
    deptRemaining,
    vatRate: settings.vat_rate_percent,
    atRiskDays: settings.at_risk_days,
    today: londonToday(),
    meName: me.full_name,
  };
}

/** A saved request in the shape the form edits (amounts as text in pounds). */
export async function loadDraft(requestId: string): Promise<(DraftForm & { requester_id: string; status: string; ref: string | null; season_id: string; updated_at: string; fromToBuy: number }) | null> {
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("requests")
    .select("*, supplier:suppliers(name), items:request_items(*), attachments:request_attachments(*)")
    .eq("id", requestId)
    .maybeSingle();
  if (!r) return null;
  const { count } = await supabase.from("to_buy_items").select("id", { count: "exact", head: true }).eq("request_id", requestId);

  return {
    id: r.id,
    ref: r.ref,
    status: r.status,
    requester_id: r.requester_id,
    season_id: r.season_id,
    updated_at: r.updated_at,
    fromToBuy: count ?? 0,
    title: r.title,
    department_id: r.department_id ?? "",
    supplier_name: r.supplier?.name ?? "",
    ships_from: r.ships_from || (r.items ?? []).find((i) => i.shipped_from)?.shipped_from || "",
    prices_include_vat: r.prices_include_vat,
    no_vat: r.no_vat,
    shipping_included: r.shipping_included,
    // Amounts go back into the form as typed, in the request's currency.
    shipping: r.shipping_included ? "" : r.shipping_original != null ? Number(r.shipping_original).toFixed(2) : penceToInput(r.shipping_pence),
    needed_by: r.needed_by ?? "",
    lead_time_days: r.lead_time_days == null ? "" : String(r.lead_time_days),
    expected_arrival: r.expected_arrival ?? "",
    purpose: r.purpose,
    notes: r.notes,
    sponsorship: r.sponsorship,
    sponsor_full_value: penceToInput(r.sponsor_full_value_pence),
    currency: isCurrency(r.currency) ? r.currency : "GBP",
    exchange_rate: Number(r.exchange_rate),
    rate_date: r.rate_date,
    items: [...(r.items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({
        key: i.id,
        id: i.id,
        name: i.name,
        quantity: String(i.quantity),
        unit_price: i.unit_price_original != null ? Number(i.unit_price_original).toFixed(2) : penceToInput(i.unit_price_pence),
        part_number: i.part_number,
        manufacturer: i.manufacturer,
        link: i.link,
        shipped_from: i.shipped_from,
      })),
    attachments: (r.attachments ?? []).map((a) => ({ id: a.id, file_name: a.file_name, storage_path: a.storage_path })),
  };
}
