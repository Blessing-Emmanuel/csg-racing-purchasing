import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken } from "@/lib/tokens";

/**
 * Looks up a still-valid invite from the token in its link.
 * Used by the signup page and the signup action.
 */
export async function findInvite(token: string) {
  if (!token) return null;
  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("invites")
    .select("id, expires_at, used_at, member:members!invites_member_id_fkey(id, uni_email, role, title, active, auth_user_id, department:departments(name))")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!invite || invite.used_at || new Date(invite.expires_at) < new Date()) return null;
  if (!invite.member || !invite.member.active || invite.member.auth_user_id) return null;
  return invite;
}
