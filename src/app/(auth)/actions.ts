"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailInUse, sendBackupEmailConfirmation } from "@/lib/backup-email";
import { sendEach } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { MIN_PASSWORD_LENGTH, emailVariants, field, isEmail, safeNext, type FormState } from "@/lib/form";
import { findInvite } from "@/lib/invites";

// One message for every sign-in failure, so the form never reveals which
// email addresses have accounts.
const SIGN_IN_ERROR = "That email and password don't match an account.";

/**
 * Finds the active member a typed email belongs to: their uni email, or their
 * backup email once it's confirmed. A uni email matches with either uni domain.
 * Returns the email their auth account uses.
 */
async function findAccountByEmail(email: string) {
  const admin = createAdminClient();
  const columns = "id, auth_user_id, uni_email, backup_email, backup_email_confirmed_at, active";
  const variants = emailVariants(email);
  let { data: member } = await admin
    .from("members")
    .select(columns)
    .in("uni_email", variants)
    .limit(1)
    .maybeSingle();
  if (!member) {
    ({ data: member } = await admin
      .from("members")
      .select(columns)
      .in("backup_email", variants)
      .limit(1)
      .not("backup_email_confirmed_at", "is", null)
      .maybeSingle());
  }
  if (!member || !member.active || !member.auth_user_id) return null;

  const { data } = await admin.auth.admin.getUserById(member.auth_user_id);
  if (!data.user?.email) return null;
  return { member, authEmail: data.user.email };
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (!email || typeof password !== "string" || !password) return { error: "Enter your email and password." };

  const account = await findAccountByEmail(email);
  if (!account) return { error: SIGN_IN_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: account.authEmail, password });
  if (error) return { error: SIGN_IN_ERROR };

  redirect(safeNext(field(formData, "next")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Sends a password reset link to both the uni and the backup email. */
export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").toLowerCase();
  const done: FormState = {
    message: "If that email belongs to an account, we've sent a reset link to your uni and backup emails.",
  };
  if (!isEmail(email)) return { error: "Enter a valid email address." };

  const account = await findAccountByEmail(email);
  if (!account) return done;

  // generateLink makes the recovery token without Supabase sending its own
  // email, so we can send it through Resend to both addresses.
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: account.authEmail });
  if (error || !data.properties?.hashed_token) {
    console.error("[auth] Could not create a recovery link:", error);
    return done;
  }
  const url = `${siteUrl()}/auth/confirm?type=recovery&token_hash=${data.properties.hashed_token}&next=/reset-password`;
  const { member } = account;
  await sendEach([member.uni_email, member.backup_email_confirmed_at ? member.backup_email : null], {
    subject: "Reset your password",
    lines: [
      "Someone asked to reset the password for your CSG Racing Purchasing account.",
      "If that was you, use the link below within an hour. If not, you can ignore this email.",
    ],
    link: { label: "Choose a new password", url },
  });
  return done;
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = formData.get("password");
  const confirm = formData.get("confirm");
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH)
    return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Couldn't update your password. Ask for a new reset link and try again." };
  redirect("/?notice=password-updated");
}

/** Finishes an invite: creates the auth account and fills in the member. */
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = field(formData, "token");
  const fullName = field(formData, "full_name").replace(/\s+/g, " ");
  const backupEmail = field(formData, "backup_email").toLowerCase();
  const password = formData.get("password");
  const confirm = formData.get("confirm");

  const invite = await findInvite(token);
  if (!invite?.member) return { error: "This invite link has expired or has already been used. Ask the admin for a new one." };
  const member = invite.member;

  if (fullName.length < 2) return { error: "Enter your full name." };
  if (!isEmail(backupEmail)) return { error: "Enter a valid backup email." };
  if (backupEmail === member.uni_email) return { error: "Your backup email must be different from your uni email." };
  if (await emailInUse(backupEmail, member.id)) return { error: "That backup email is already used by another account." };
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH)
    return { error: `Your password needs at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (password !== confirm) return { error: "The two passwords don't match." };

  // The invite link proves they own the uni email, so it's created confirmed.
  const admin = createAdminClient();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: member.uni_email,
    password,
    email_confirm: true,
  });
  if (createError || !created.user) {
    console.error("[auth] createUser failed:", createError);
    return { error: "Couldn't create your account. Ask the admin to send a new invite." };
  }

  const { error: updateError } = await admin
    .from("members")
    .update({ auth_user_id: created.user.id, full_name: fullName })
    .eq("id", member.id);
  if (updateError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: "Couldn't finish setting up your account. Try again." };
  }
  await admin.from("invites").update({ used_at: new Date().toISOString() }).eq("id", invite.id);
  await sendBackupEmailConfirmation(member.id, backupEmail);

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email: member.uni_email, password });
  redirect("/");
}
