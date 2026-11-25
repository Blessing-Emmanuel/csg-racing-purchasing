"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifyOrdered, notifyProofUploaded, notifyReturnRequested } from "@/lib/notify";
import { field, type FormState } from "@/lib/form";
import { parsePounds } from "@/lib/format";
import { refreshRate } from "@/lib/request-rate";

function done(id: string, message: string): FormState {
  revalidatePath(`/requests/${id}`);
  revalidatePath("/", "layout");
  return { message };
}

export async function markOrdered(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const supabase = await createClient();
  // Foreign-currency orders take the rate on the day the money is spent.
  const rateError = await refreshRate(supabase, id);
  if (rateError) return { error: rateError };
  const { error } = await supabase.rpc("mark_ordered", {
    p_request_id: id,
    p_expected_arrival: field(formData, "expected_arrival"),
    p_order_reference: field(formData, "order_reference"),
  });
  if (error) return { error: error.message.includes("date") ? "Add the expected arrival date." : error.message };
  await notifyOrdered(id);
  return done(id, "Marked ordered. The requester has been emailed.");
}

export async function setExpectedArrival(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "request_id");
  const supabase = await createClient();
  const date = field(formData, "expected_arrival");
  const { error } = await supabase.rpc("set_expected_arrival", { p_request_id: id, p_date: date || (null as unknown as string) });
  if (error) return { error: error.message };
  return done(id, "Expected arrival updated.");
}

/** Called after the browser has uploaded the photo to the proofs bucket. */
export async function addProof(requestId: string, path: string, fileName: string): Promise<FormState> {
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_delivery_proof", { p_request_id: requestId, p_storage_path: path, p_file_name: fileName });
  if (error) return { error: error.message };
  await notifyProofUploaded(requestId, me.id);
  return done(requestId, "Photo added. Someone else needs to confirm it.");
}

export async function confirmProof(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_delivery_proof", { p_proof_id: field(formData, "proof_id") });
  if (error) return { error: error.message };
  return done(field(formData, "request_id"), "Confirmed. It's marked as delivered.");
}

/** Called after the browser has uploaded the return proof to the returns bucket. */
export async function requestReturn(requestId: string, reason: string, path: string, fileName: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_return", {
    p_request_id: requestId,
    p_reason: reason,
    p_proof_path: path,
    p_proof_file_name: fileName,
  });
  if (error) return { error: error.message };
  await notifyReturnRequested(requestId);
  return done(requestId, "Return requested. The Team Principal has been emailed.");
}

export async function decideReturn(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const approve = field(formData, "decision") === "approve";
  const refundText = field(formData, "refund");
  const refund = parsePounds(refundText);
  if (approve && refund === null) return { error: "Enter the refund amount, for example 18.60." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_return", {
    p_return_id: field(formData, "return_id"),
    p_approve: approve,
    p_refund_pence: approve ? refund! : (null as unknown as number),
    p_comment: field(formData, "comment"),
  });
  if (error) return { error: error.message };
  return done(field(formData, "request_id"), approve ? "Return approved." : "Return declined.");
}

export async function overrideBlock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("override_proof_block", { p_member_id: field(formData, "member_id") });
  if (error) return { error: error.message };
  revalidatePath("/approvals");
  revalidatePath("/admin");
  return { message: "Override given for 7 days." };
}
