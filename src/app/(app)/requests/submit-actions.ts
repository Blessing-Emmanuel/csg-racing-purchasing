"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifySponsorshipLogged, notifySubmitted } from "@/lib/notify";
import type { FormState } from "@/lib/form";
import { refreshRate } from "@/lib/request-rate";

/** Every item needs a part number before a request can be submitted or logged. */
async function missingPartNumber(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<boolean> {
  const { data } = await supabase.from("request_items").select("part_number").eq("request_id", id);
  return (data ?? []).some((i) => !i.part_number.trim());
}

/** Submits (or resubmits) a request through the submit_request database function. */
export async function submitRequest(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  if (await missingPartNumber(supabase, id)) return { error: "Every item needs a part number" };
  const { data: where } = await supabase.from("requests").select("ships_from").eq("id", id).single();
  if (!where?.ships_from.trim()) return { error: "Add the country it ships from" };
  const rateError = await refreshRate(supabase, id);
  if (rateError) return { error: rateError };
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
  if (await missingPartNumber(supabase, id)) return { error: "Every item needs a part number" };
  const { data: ref, error } = await supabase.rpc("log_full_sponsorship", { p_request_id: id });
  if (error || !ref) return { error: error?.message ?? "Couldn't log the sponsored item." };
  await notifySponsorshipLogged(ref);
  revalidatePath("/", "layout");
  redirect(`/sponsorship?notice=logged`);
}
