import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailInUse } from "@/lib/backup-email";
import { hashToken } from "@/lib/tokens";

/**
 * Backup-email confirmation links land here. A valid token makes the pending
 * address the member's backup email, which can then be used to sign in.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const fail = NextResponse.redirect(new URL("/login?error=confirm-link", request.url));
  if (!token) return fail;

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("email_confirmations")
    .select("id, member_id, email, expires_at, used_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) return fail;
  if (await emailInUse(row.email, row.member_id)) return fail;

  const now = new Date().toISOString();
  const { error } = await admin
    .from("members")
    .update({ backup_email: row.email, backup_email_confirmed_at: now, pending_backup_email: null })
    .eq("id", row.member_id);
  if (error) return fail;
  await admin.from("email_confirmations").update({ used_at: now }).eq("id", row.id);

  return NextResponse.redirect(new URL("/login?notice=backup-confirmed", request.url));
}
