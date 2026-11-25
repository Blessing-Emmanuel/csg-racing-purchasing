"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { emailInUse, sendBackupEmailConfirmation } from "@/lib/backup-email";
import { MIN_PASSWORD_LENGTH, field, isEmail, type FormState } from "@/lib/form";

/** Display name only. Full names are fixed and shown on requests and approvals. */
export async function saveName(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_display_name", { p_display_name: field(formData, "display_name") });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Display name saved" };
}

/** The new address only becomes the backup email once its link is clicked. */
export async function changeBackupEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireMember();
  const email = field(formData, "backup_email").toLowerCase();
  if (!isEmail(email)) return { error: "Enter a valid email address" };
  if (email === me.uni_email) return { error: "Your backup email must be different from your uni email" };
  if (email === me.backup_email) return { message: "That's already your backup email" };
  if (await emailInUse(email, me.id)) return { error: "That email is already used by another account" };
  await sendBackupEmailConfirmation(me.id, email);
  revalidatePath("/", "layout");
  return { message: `We've sent a confirmation link to ${email}` };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const current = formData.get("current");
  const next = formData.get("password");
  const confirm = formData.get("confirm");
  if (typeof next !== "string" || next.length < MIN_PASSWORD_LENGTH) return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters` };
  if (next !== confirm) return { error: "The two new passwords don't match" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;
  // Check the current password before changing it.
  if (!email || typeof current !== "string" || (await supabase.auth.signInWithPassword({ email, password: current })).error)
    return { error: "Your current password isn't right" };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return { error: "Couldn't update your password, try again" };
  return { message: "Password updated" };
}

export async function setTheme(theme: "light" | "dark" | "system"): Promise<void> {
  await requireMember();
  const supabase = await createClient();
  await supabase.rpc("set_my_theme", { p_theme: theme });
  revalidatePath("/", "layout");
}

export async function completeTour(): Promise<void> {
  await requireMember();
  const supabase = await createClient();
  await supabase.rpc("complete_tour");
}

/**
 * Saves a photo the browser has just uploaded to the avatars bucket (or, with
 * null, goes back to initials), then removes the old file.
 */
export async function setAvatar(path: string | null): Promise<FormState> {
  const me = await requireMember();
  const supabase = await createClient();
  // The generated types don't know the function accepts null (= no photo).
  const { error } = await supabase.rpc("set_my_avatar", { p_path: path as string });
  if (error) return { error: error.message };
  if (me.avatar_path && me.avatar_path !== path) {
    await supabase.storage.from("avatars").remove([me.avatar_path]);
  }
  revalidatePath("/", "layout");
  return { message: path ? "Photo updated" : "Photo removed" };
}
