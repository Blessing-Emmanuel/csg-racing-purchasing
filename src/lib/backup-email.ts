import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { emailVariants } from "@/lib/form";
import { hashToken, newToken } from "@/lib/tokens";

/** Is this address (with either uni domain) already someone's uni or backup email? */
export async function emailInUse(email: string, exceptMemberId?: string): Promise<boolean> {
  const admin = createAdminClient();
  for (const column of ["uni_email", "backup_email"] as const) {
    let query = admin.from("members").select("id").in(column, emailVariants(email));
    if (exceptMemberId) query = query.neq("id", exceptMemberId);
    const { data } = await query.limit(1);
    if (data && data.length > 0) return true;
  }
  return false;
}

/**
 * Stores `email` as the member's pending backup email and sends a
 * confirmation link to it. The current backup email (if any) keeps working
 * until the new one is confirmed. Links last 7 days.
 */
export async function sendBackupEmailConfirmation(memberId: string, email: string): Promise<void> {
  const admin = createAdminClient();
  const token = newToken();
  await admin.from("members").update({ pending_backup_email: email }).eq("id", memberId);
  await admin.from("email_confirmations").insert({
    member_id: memberId,
    email,
    token_hash: hashToken(token),
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  });
  await sendEmail({
    to: email,
    subject: "Confirm your backup email",
    lines: [
      "Confirm this address as your backup email for CSG Racing Purchasing.",
      "Once it's confirmed you can sign in with it, and your account keeps working after your uni email is closed.",
    ],
    link: { label: "Confirm backup email", url: `${siteUrl()}/confirm-email?token=${token}` },
  });
}
