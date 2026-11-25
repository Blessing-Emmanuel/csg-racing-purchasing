"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifySponsorshipLogged } from "@/lib/notify";
import { field, type FormState } from "@/lib/form";
import { formatPence, parsePounds } from "@/lib/format";

export async function logSponsorMoney(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const amount = parsePounds(field(formData, "amount"));
  if (!amount) return { error: "Enter the amount, for example 500." };
  const supabase = await createClient();
  const supplierId = field(formData, "supplier_id");
  const { data: ref, error } = await supabase.rpc("log_sponsor_money", {
    p_supplier_id: supplierId,
    p_amount_pence: amount,
    p_notes: field(formData, "notes"),
  });
  if (error || !ref) return { error: error?.message ?? "Couldn't log it." };
  const { data: s } = await supabase.from("suppliers").select("name").eq("id", supplierId).single();
  await notifySponsorshipLogged(`${ref} · ${formatPence(amount)} sponsor money from ${s?.name ?? "a sponsor"}`);
  revalidatePath("/", "layout");
  return { message: `Logged as ${ref}. The finance lead has been emailed.` };
}

export async function acknowledge(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("acknowledge_sponsorship", { p_kind: field(formData, "kind"), p_id: field(formData, "id") });
  if (error) return { error: error.message };
  revalidatePath("/sponsorship");
  return { message: "Acknowledged." };
}
