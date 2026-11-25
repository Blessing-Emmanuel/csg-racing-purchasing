"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSeason } from "@/lib/season";
import { formatTime, parsePounds } from "@/lib/format";
import type { FormState } from "@/lib/form";
import type { DraftForm } from "./draft";
import { getRate, isCurrency, type Currency, type Rate } from "@/lib/fx";

/** Today's rate for the form to preview pounds. Null if the rate service is down. */
export async function fetchRate(currency: string): Promise<Rate | null> {
  await requireMember();
  return isCurrency(currency) ? getRate(currency) : null;
}

/** A typed amount ("40.00") as a number (40), or null. */
function typedAmount(s: string): number | null {
  const minor = parsePounds(s);
  return minor === null ? null : minor / 100;
}

export type SaveResult =
  | { ok: true; id: string; savedAt: string; itemIds: Record<string, string> }
  | { ok: false; error: string };

/** "12" → 12, "" or nonsense → null. */
function intOrNull(s: string, min: number): number | null {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= min ? n : null;
}

/**
 * Saves a draft (or a request with changes requested). Called automatically
 * a moment after every change, and by the Save draft button.
 *
 * Drafts can be incomplete: blank or invalid numbers are saved as blank, and
 * the full checks happen when the request is submitted. RLS makes sure only
 * the requester can save, and only while the request is editable.
 */
export async function saveDraft(form: DraftForm): Promise<SaveResult> {
  await requireMember();
  const supabase = await createClient();

  // Prices are typed in the request's currency and stored in pounds as well,
  // at today's rate. Submitting and ordering refresh the rate again.
  const currency: Currency = isCurrency(form.currency) ? form.currency : "GBP";
  const fx = await getRate(currency);
  if (!fx) return { ok: false, error: "Couldn't get today's exchange rate. Try again in a moment." };
  const toPence = (amount: number | null) => (amount === null ? null : Math.round(amount * fx.rate * 100));

  let supplierId: string | null = null;
  if (form.supplier_name.trim()) {
    const { data, error } = await supabase.rpc("get_or_create_supplier", { p_name: form.supplier_name });
    if (error) return { ok: false, error: error.message };
    supplierId = data;
  }

  const fields = {
    title: form.title.trim(),
    department_id: form.department_id || null,
    supplier_id: supplierId,
    ships_from: form.ships_from.trim(),
    prices_include_vat: form.prices_include_vat,
    no_vat: form.no_vat,
    shipping_included: form.shipping_included,
    shipping_original: form.shipping_included ? 0 : (typedAmount(form.shipping) ?? 0),
    shipping_pence: form.shipping_included ? 0 : (toPence(typedAmount(form.shipping)) ?? 0),
    currency,
    exchange_rate: fx.rate,
    rate_date: fx.date,
    needed_by: form.needed_by || null,
    lead_time_days: intOrNull(form.lead_time_days, 0),
    expected_arrival: form.expected_arrival || null,
    purpose: form.purpose,
    notes: form.notes,
    sponsorship: form.sponsorship,
    sponsor_full_value_pence: form.sponsorship === "partial" ? parsePounds(form.sponsor_full_value) : null,
  };

  let id = form.id;
  if (!id) {
    const season = await getCurrentSeason();
    const { data, error } = await supabase
      .from("requests")
      .insert({ ...fields, season_id: season.id })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Couldn't save the draft." };
    id = data.id;
  } else {
    const { data, error } = await supabase.from("requests").update(fields).eq("id", id).select("id");
    if (error) return { ok: false, error: "Couldn't save the draft." };
    if (!data?.length) return { ok: false, error: "This request can't be edited any more." };
  }

  // Items: update the ones we have, add new ones, remove the rest.
  const itemIds: Record<string, string> = {};
  const keepIds: string[] = [];
  for (const [position, item] of form.items.entries()) {
    const row = {
      position,
      name: item.name.trim(),
      quantity: intOrNull(item.quantity, 1) ?? 1,
      unit_price_original: typedAmount(item.unit_price),
      unit_price_pence: toPence(typedAmount(item.unit_price)),
      part_number: item.part_number.trim(),
      manufacturer: item.manufacturer.trim(),
      link: item.link.trim(),
      // Every item ships from the request's country.
      shipped_from: form.ships_from.trim(),
    };
    if (item.id) {
      await supabase.from("request_items").update(row).eq("id", item.id);
      keepIds.push(item.id);
      itemIds[item.key] = item.id;
    } else {
      const { data } = await supabase
        .from("request_items")
        .insert({ ...row, request_id: id })
        .select("id")
        .single();
      if (data) {
        keepIds.push(data.id);
        itemIds[item.key] = data.id;
      }
    }
  }
  let removal = supabase.from("request_items").delete().eq("request_id", id);
  if (keepIds.length) removal = removal.not("id", "in", `(${keepIds.join(",")})`);
  await removal;

  revalidatePath(`/requests/${id}`);
  return { ok: true, id, savedAt: formatTime(new Date()), itemIds };
}

/** Deletes one or more of your own drafts. Submitted requests can never be deleted. */
export async function deleteDrafts(ids: string[]): Promise<FormState> {
  await requireMember();
  if (!ids.length) return { error: "Select at least one draft." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("requests").delete().in("id", ids).eq("status", "draft").select("id");
  if (error) return { error: "Couldn't delete." };
  revalidatePath("/", "layout");
  const n = data?.length ?? 0;
  return { message: n === 1 ? "Draft deleted." : `${n} drafts deleted.` };
}

export async function deleteDraftAndLeave(id: string) {
  const result = await deleteDrafts([id]);
  if (result?.error) return result;
  redirect("/?notice=draft-deleted");
}

/** Records a file the browser has just uploaded to the attachments bucket. */
export async function addAttachment(input: {
  requestId: string;
  path: string;
  name: string;
  type: string;
  size: number;
}): Promise<{ id?: string; error?: string }> {
  await requireMember();
  if (!input.path.startsWith(`${input.requestId}/`)) return { error: "Bad file path." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("request_attachments")
    .insert({
      request_id: input.requestId,
      storage_path: input.path,
      file_name: input.name,
      content_type: input.type,
      size_bytes: input.size,
    })
    .select("id")
    .single();
  if (error || !data) return { error: "Couldn't attach the file." };
  revalidatePath(`/requests/${input.requestId}`);
  return { id: data.id };
}

export async function removeAttachment(id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data } = await supabase.from("request_attachments").delete().eq("id", id).select("storage_path, request_id");
  const row = data?.[0];
  if (!row) return { error: "Couldn't remove it." };
  await supabase.storage.from("attachments").remove([row.storage_path]);
  revalidatePath(`/requests/${row.request_id}`);
  return { message: "Removed." };
}
