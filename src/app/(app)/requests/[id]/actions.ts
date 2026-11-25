"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifyReviewed } from "@/lib/notify";
import { checkbox, field, type FormState } from "@/lib/form";

/**
 * Actions on the request page. Each one calls a database function, which
 * checks the caller's role and the request's status; these wrappers only
 * pass the form values through and send the emails.
 */

function done(id: string, message: string): FormState {
  revalidatePath(`/requests/${id}`);
  revalidatePath("/", "layout");
  return { message };
}

export async function reviewRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const decision = field(formData, "decision") as "approve" | "changes" | "reject";
  const comment = field(formData, "comment");
  const supabase = await createClient();

  const { data: before } = await supabase.from("requests").select("status").eq("id", id).single();
  const stage = before?.status === "awaiting_supervisor" ? "supervisor" : "team_principal";
  const { error } = await supabase.rpc("review_request", { p_request_id: id, p_decision: decision, p_comment: comment });
  if (error) return { error: error.message };

  await notifyReviewed(id, decision, stage, comment);
  return done(id, decision === "approve" ? "Approved." : decision === "changes" ? "Changes requested." : "Rejected.");
}

export async function cancelRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const supabase = await createClient();
  const { data: added, error } = await supabase.rpc("cancel_request", {
    p_request_id: id,
    p_add_back: checkbox(formData, "add_back"),
  });
  if (error) return { error: error.message };
  return done(id, added ? `Cancelled. ${added} item${added === 1 ? " is" : "s are"} back on the to-buy wishlist.` : "Cancelled.");
}

export async function setUrgent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const urgent = field(formData, "urgent") === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_urgent", { p_request_id: id, p_urgent: urgent });
  if (error) return { error: error.message };
  return done(id, urgent ? "Marked urgent." : "No longer urgent.");
}

export async function addComment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const body = field(formData, "body");
  if (!body) return { error: "Write a comment first." };
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ request_id: id, body });
  if (error) return { error: "Couldn't add the comment." };
  revalidatePath(`/requests/${id}`);
  return { message: "Comment added." };
}
