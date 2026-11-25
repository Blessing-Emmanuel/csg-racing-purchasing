"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSeason } from "@/lib/season";
import { notifyClaim } from "@/lib/notify";
import { field, type FormState } from "@/lib/form";
import { parsePounds } from "@/lib/format";
import { londonToday } from "@/lib/format";

export type ClaimInput = {
  id: string | null;
  already_bought: boolean;
  item: string;
  department_id: string;
  where_bought: string;
  price: string;
  price_includes_vat: boolean;
  bought_on: string;
  reason: string;
  notes: string;
  receipt_path: string | null;
  receipt_name: string | null;
  // Bank details to pay the claim back into. Kept in a separate, private
  // table (only the claimant and the Supervisor can read it).
  account_name: string;
  bank_name: string;
  sort_code: string;
  account_number: string;
};

/** Saves a claim as a draft, and submits it when `submit` is true. */
export async function saveClaim(input: ClaimInput, submit: boolean): Promise<FormState & { id?: string }> {
  await requireMember();
  const supabase = await createClient();
  const priceText = input.price.trim();
  const price = parsePounds(priceText);
  if (priceText && price === null) return { error: "The price should be an amount like 12.99." };

  const fields = {
    already_bought: input.already_bought,
    item: input.item.trim(),
    department_id: input.department_id || null,
    where_bought: input.where_bought.trim(),
    price_pence: price,
    price_includes_vat: input.price_includes_vat,
    bought_on: input.bought_on || null,
    reason: input.reason.trim(),
    notes: input.notes.trim(),
    receipt_path: input.receipt_path,
    receipt_name: input.receipt_name,
  };

  let id = input.id;
  if (!id) {
    const season = await getCurrentSeason();
    const { data, error } = await supabase
      .from("reimbursement_claims")
      .insert({ ...fields, season_id: season.id })
      .select("id")
      .single();
    if (error || !data) return { error: "Couldn't save the claim." };
    id = data.id;
  } else {
    const { data, error } = await supabase.from("reimbursement_claims").update(fields).eq("id", id).select("id");
    if (error || !data?.length) return { error: "This claim can't be edited any more." };
  }

  // Bank details: saved whenever any are filled in; all of them are needed to submit.
  const bank = [input.account_name, input.bank_name, input.sort_code, input.account_number].map((v) => v.trim());
  if (bank.some(Boolean)) {
    const { error } = await supabase.rpc("set_claim_bank_details", {
      p_claim_id: id,
      p_account_name: bank[0],
      p_bank_name: bank[1],
      p_sort_code: bank[2],
      p_account_number: bank[3],
    });
    if (error) return { id, error: `Saved as a draft, but the bank details weren't saved: ${error.message}` };
  }

  if (submit) {
    if (bank.some((v) => !v)) return { id, error: "Saved as a draft. Add all the bank details before submitting" };
    const { data: status, error } = await supabase.rpc("submit_claim", { p_claim_id: id });
    if (error || !status) {
      revalidatePath("/reimbursements");
      return { id, error: `Saved as a draft, but not submitted: ${error?.message ?? "something went wrong"}.` };
    }
    await notifyClaim(id, status);
    revalidatePath("/", "layout");
    redirect(`/reimbursements?claim=${id}&notice=submitted`);
  }
  revalidatePath("/reimbursements");
  return { id, message: "Draft saved." };
}

export async function deleteClaimDraft(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data } = await supabase.from("reimbursement_claims").delete().eq("id", id).eq("status", "draft").select("id");
  if (!data?.length) return { error: "Only drafts can be deleted." };
  revalidatePath("/reimbursements");
  redirect("/reimbursements?notice=deleted");
}

export async function reviewClaim(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "claim_id");
  const supabase = await createClient();
  const { data: status, error } = await supabase.rpc("review_claim", {
    p_claim_id: id,
    p_decision: field(formData, "decision") as "approve" | "changes" | "reject",
    p_comment: field(formData, "comment"),
  });
  if (error || !status) return { error: error?.message ?? "Couldn't save the review." };
  await notifyClaim(id, status);
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function payClaim(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const id = field(formData, "claim_id");
  const supabase = await createClient();
  // Paid today: the supervisor doesn't need to type the date.
  const { error } = await supabase.rpc("mark_claim_paid", { p_claim_id: id, p_paid_on: londonToday() });
  if (error) return { error: error.message };
  await notifyClaim(id, "paid");
  revalidatePath("/", "layout");
  return { message: "Marked paid" };
}

/** Called after the browser has uploaded the receipt to the receipts bucket. */
export async function addReceipt(id: string, path: string, name: string, boughtOn: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_claim_receipt", {
    p_claim_id: id,
    p_path: path,
    p_name: name,
    p_bought_on: boughtOn || (null as unknown as string),
  });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Proof of payment added" };
}
