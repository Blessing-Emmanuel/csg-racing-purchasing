"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireAdmin, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SEASON_COOKIE, getCurrentSeason } from "@/lib/season";
import { checkbox, field, type FormState } from "@/lib/form";
import { parsePounds } from "@/lib/format";

/**
 * Admin page actions. Each starts with requireAdmin(), and the database
 * checks again (RLS policies or the function's own admin check).
 */

function saved(message = "Saved."): FormState {
  revalidatePath("/", "layout");
  return { message };
}

export async function saveRules(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const risk = Number(field(formData, "at_risk_days"));
  const vat = Number(field(formData, "vat_rate_percent").replace("%", ""));
  if (!Number.isInteger(risk) || risk < 0) return { error: "The at-risk window must be a whole number of days." };
  if (!Number.isFinite(vat) || vat < 0 || vat >= 100) return { error: "The VAT rate must be a percentage, like 20." };
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update({ at_risk_days: risk, vat_rate_percent: vat }).eq("id", 1);
  return error ? { error: "Couldn't save the rules." } : saved("Rules saved.");
}

/** Budgets are optional: a blank box removes the department's budget. */
export async function saveBudgets(_prev: FormState, formData: FormData): Promise<FormState> {
  // Also used from the dashboard's "Set budgets" (admin, Team Principal, Operations Head).
  const me = await requireMember();
  if (!me.can_set_budgets) return { error: "Only the admin, Team Principal or Operations Head can set budgets" };
  const season = await getCurrentSeason();
  const supabase = await createClient();
  const { data: existing } = await supabase.from("budgets").select("id, department_id").eq("season_id", season.id);

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("budget_") || typeof value !== "string") continue;
    const departmentId = key.slice("budget_".length);
    const row = existing?.find((b) => b.department_id === departmentId);
    if (value.trim() === "") {
      if (row) await supabase.from("budgets").delete().eq("id", row.id);
      continue;
    }
    const amount = parsePounds(value);
    if (amount === null) return { error: `“${value}” isn't an amount. Use something like 3000 or 3,000.00.` };
    const { error } = row
      ? await supabase.from("budgets").update({ amount_pence: amount }).eq("id", row.id)
      : await supabase.from("budgets").insert({ season_id: season.id, department_id: departmentId, amount_pence: amount });
    if (error) return { error: "Couldn't save the budgets." };
  }
  return saved("Budgets saved.");
}

export async function addDepartment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const name = field(formData, "name");
  if (!name) return { error: "Enter a department name." };
  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert({ name, sort_order: 100 });
  if (error) return { error: error.code === "23505" ? "That department already exists." : "Couldn't add it." };
  return saved(`Added ${name}.`);
}

export async function addSupplier(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("get_or_create_supplier", { p_name: field(formData, "name") });
  return error ? { error: error.message } : saved("Supplier added.");
}

export async function updateSupplier(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const isSponsor = checkbox(formData, "is_sponsor");
  const kind = (isSponsor ? field(formData, "default_sponsorship") : "none") as "none" | "money" | "partial";
  const discountText = field(formData, "discount").replace("%", "");
  const discount = kind === "partial" && discountText ? Number(discountText) : null;
  if (discount !== null && (!Number.isFinite(discount) || discount <= 0 || discount > 100))
    return { error: "The discount must be a percentage between 1 and 100." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("suppliers")
    .update({ is_sponsor: isSponsor, default_sponsorship: kind, default_discount_percent: discount })
    .eq("id", field(formData, "supplier_id"));
  return error ? { error: "Couldn't save the supplier." } : saved("Supplier saved.");
}

export async function startNewSeason(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_new_season", {
    p_name: field(formData, "name"),
    p_carry_to_buy: checkbox(formData, "carry_to_buy"),
    p_carry_undelivered: checkbox(formData, "carry_undelivered"),
  });
  if (error) return { error: error.message };
  // Show the new season straight away, rather than the one picked before.
  (await cookies()).delete(SEASON_COOKIE);
  return saved(`Started ${field(formData, "name")}. The previous season is now read-only.`);
}
