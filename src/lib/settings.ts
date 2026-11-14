import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AppSettings = { overdue_cap: number; at_risk_days: number; vat_rate_percent: number };

/** The admin's rules (Admin → Rules). Falls back to the defaults from the spec. */
export const getSettings = cache(async (): Promise<AppSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("overdue_cap, at_risk_days, vat_rate_percent").eq("id", 1).maybeSingle();
  return {
    overdue_cap: data?.overdue_cap ?? 3,
    at_risk_days: data?.at_risk_days ?? 14,
    vat_rate_percent: Number(data?.vat_rate_percent ?? 20),
  };
});

/** Departments in display order. */
export const getDepartments = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id, name").order("sort_order").order("name");
  return data ?? [];
});

/** Every member with their role label, for "added by" filters and names. */
export const getMembers = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("members")
    .select("id, full_name, uni_email, role, active, is_admin, is_finance, auth_user_id, department:departments(name)")
    .order("full_name");
  return (data ?? []).map((m) => ({ ...m, department_name: m.department?.name ?? null }));
});
