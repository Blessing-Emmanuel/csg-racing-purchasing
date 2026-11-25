import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "@/lib/format";

export type CurrentMember = {
  id: string;
  full_name: string;
  /** What they like to be called (sidebar, "Welcome back"). Their full name unless they've set one. */
  display_name: string;
  role: "team_principal" | "supervisor" | "head";
  department_id: string | null;
  department_name: string | null;
  role_label: string;
  is_admin: boolean;
  is_finance: boolean;
  is_team_principal: boolean;
  /** The admin, Team Principal and Operations Head (finance) set department budgets. */
  can_set_budgets: boolean;
  is_supervisor: boolean;
  uni_email: string;
  backup_email: string | null;
  backup_email_confirmed_at: string | null;
  pending_backup_email: string | null;
  theme: "light" | "dark" | "system";
  tour_completed_at: string | null;
  avatar_colour_slot: number;
  avatar_path: string | null;
  /** A signed link to their photo, or null for the initials avatar. */
  avatar_url: string | null;
};

/**
 * The signed-in member, or null. Cached for the length of one request, so
 * layouts and pages can all call it without extra queries.
 *
 * Inactive members get null: the members table's RLS only shows rows to
 * active members.
 */
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: m } = await supabase
    .from("members")
    .select("*, department:departments(name)")
    .eq("auth_user_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (!m) return null;

  const department_name = m.department?.name ?? null;
  // Photos are private files, so show them through a short-lived signed link.
  let avatar_url: string | null = null;
  if (m.avatar_path) {
    const { data } = await supabase.storage.from("avatars").createSignedUrl(m.avatar_path, 60 * 60);
    avatar_url = data?.signedUrl ?? null;
  }
  return {
    id: m.id,
    full_name: m.full_name ?? m.uni_email,
    display_name: m.display_name ?? m.full_name ?? m.uni_email,
    role: m.role,
    department_id: m.department_id,
    department_name,
    role_label: roleLabel({ role: m.role, department_name, title: m.title }),
    is_admin: m.is_admin,
    is_finance: m.is_finance,
    is_team_principal: m.role === "team_principal",
    can_set_budgets: m.is_admin || m.is_finance || m.role === "team_principal",
    is_supervisor: m.role === "supervisor",
    uni_email: m.uni_email,
    backup_email: m.backup_email,
    backup_email_confirmed_at: m.backup_email_confirmed_at,
    pending_backup_email: m.pending_backup_email,
    theme: m.theme,
    tour_completed_at: m.tour_completed_at,
    avatar_colour_slot: m.avatar_colour_slot,
    avatar_path: m.avatar_path,
    avatar_url,
  };
});

/** The signed-in member. Sends anyone else to the sign-in page. */
export async function requireMember(): Promise<CurrentMember> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  return member;
}

/** The signed-in admin. Anyone else is sent to the dashboard. */
export async function requireAdmin(): Promise<CurrentMember> {
  const member = await requireMember();
  if (!member.is_admin) redirect("/");
  return member;
}
