"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { checkbox, field, type FormState } from "@/lib/form";
import { hashToken, newToken } from "@/lib/tokens";
import { roleLabel } from "@/lib/format";
import type { Database } from "@/lib/database.types";

type Role = Database["public"]["Enums"]["member_role"];

// Long enough to mean "until reactivated".
const BAN_FOREVER = "876000h";

/**
 * Creates an invite token for a member and emails the link to their uni email.
 * Returns the link, so the admin can copy it when email isn't set up (local).
 */
async function sendInvite(memberId: string): Promise<{ link?: string; error?: string }> {
  const supabase = await createClient();
  const token = newToken();
  const { error } = await supabase.rpc("admin_create_invite", { p_member_id: memberId, p_token_hash: hashToken(token) });
  if (error) return { error: error.message };

  const { data: m } = await supabase
    .from("members")
    .select("uni_email, role, title, department:departments(name)")
    .eq("id", memberId)
    .single();
  if (!m) return { error: "Member not found." };

  const link = `${siteUrl()}/signup?token=${token}`;
  await sendEmail({
    to: m.uni_email,
    subject: "You're invited to CSG Racing Purchasing",
    lines: [
      `You've been invited to CSG Racing Purchasing as ${roleLabel({ role: m.role, department_name: m.department?.name, title: m.title })}.`,
      "Use the link below to set up your account. It works once and expires in 7 days.",
    ],
    link: { label: "Set up your account", url: link },
  });
  return { link };
}

function inviteMessage(link: string | undefined, prefix: string): string {
  // Without Resend (local development) the link is also shown on screen.
  return process.env.RESEND_API_KEY || !link ? prefix : `${prefix} Email isn't set up here, so copy the link: ${link}`;
}

export async function inviteMember(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: memberId, error } = await supabase.rpc("admin_invite_member", {
    p_uni_email: field(formData, "uni_email"),
    p_role: field(formData, "role") as Role,
    p_department_id: field(formData, "department_id") || (null as unknown as string),
    p_is_admin: false,
    p_is_finance: checkbox(formData, "is_finance"),
  });
  if (error || !memberId) return { error: error?.message ?? "Couldn't invite them." };
  await supabase.rpc("admin_set_member_title", { p_member_id: memberId, p_title: field(formData, "title") });

  const sent = await sendInvite(memberId);
  revalidatePath("/admin");
  if (sent.error) return { error: sent.error };
  return { message: inviteMessage(sent.link, "Invite sent.") };
}

export async function resendInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const sent = await sendInvite(field(formData, "member_id"));
  revalidatePath("/admin");
  if (sent.error) return { error: sent.error };
  return { message: inviteMessage(sent.link, "New invite sent. The old link no longer works.") };
}

export async function updateMember(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_member", {
    p_member_id: field(formData, "member_id"),
    p_role: field(formData, "role") as Role,
    p_department_id: field(formData, "department_id") || (null as unknown as string),
    p_is_finance: checkbox(formData, "is_finance"),
  });
  if (!error) await supabase.rpc("admin_set_member_title", { p_member_id: field(formData, "member_id"), p_title: field(formData, "title") });
  revalidatePath("/admin");
  return error ? { error: error.message } : { message: "Saved." };
}

/** Inactive members are banned in Supabase Auth too, so they can't get a new session. */
export async function setMemberActive(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const active = field(formData, "active") === "true";
  const supabase = await createClient();
  const { data: authUserId, error } = await supabase.rpc("admin_set_member_active", {
    p_member_id: field(formData, "member_id"),
    p_active: active,
  });
  if (error) return { error: error.message };
  if (authUserId) {
    const { error: banError } = await createAdminClient().auth.admin.updateUserById(authUserId, {
      ban_duration: active ? "none" : BAN_FOREVER,
    });
    if (banError) console.error("[admin] Could not update the auth ban:", banError);
  }
  revalidatePath("/admin");
  return { message: active ? "Reactivated." : "Made inactive. They can no longer sign in." };
}

export async function transferAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_admin", { p_member_id: field(formData, "member_id") });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Admin transferred." };
}

/**
 * Makes the member's backup email the email on their auth account, for when
 * their uni email is closed. Either email still works for signing in.
 * The admin can do it for anyone; members can do it for themselves.
 */
export async function switchToBackupEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("prepare_switch_to_backup_email", {
    p_member_id: field(formData, "member_id"),
  });
  const row = data?.[0];
  if (error || !row) return { error: error?.message ?? "Couldn't switch the email" };

  const { error: authError } = await createAdminClient().auth.admin.updateUserById(row.auth_user_id, {
    email: row.backup_email,
    email_confirm: true,
  });
  if (authError) return { error: "Couldn't update the sign-in email, try again" };
  revalidatePath("/admin");
  return { message: `Sign-in email switched to ${row.backup_email}` };
}
