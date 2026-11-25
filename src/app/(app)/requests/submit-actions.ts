"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifySponsorshipLogged, notifySubmitted } from "@/lib/notify";
import type { FormState } from "@/lib/form";

/** Submits (or resubmits) a request through the submit_request database function. */
export async function submitRequest(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data: before } = await supabase.from("requests").select("status").eq("id", id).single();
  const { data: status, error } = await supabase.rpc("submit_request", { p_request_id: id });
  if (error || !status) return { error: error?.message ?? "Couldn't submit the request." };

  await notifySubmitted(id, status, before?.status === "changes_requested");
  revalidatePath("/", "layout");
  redirect(`/requests/${id}?notice=${before?.status === "changes_requested" ? "resubmitted" : "submitted"}`);
}

/** Fully sponsored items skip approval and go to the Sponsorship log. */
export async function logFullSponsorship(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data: ref, error } = await supabase.rpc("log_full_sponsorship", { p_request_id: id });
  if (error || !ref) return { error: error?.message ?? "Couldn't log the sponsored item." };
  await notifySponsorshipLogged(ref);
  revalidatePath("/", "layout");
  redirect(`/sponsorship?notice=logged`);
}
