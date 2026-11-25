"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSeason } from "@/lib/season";
import { field, type FormState } from "@/lib/form";
import { parsePounds } from "@/lib/format";

/** Reads an optional whole number (quantity, lead time). Undefined means "invalid". */
function optionalInt(value: string, min: number): number | null | undefined {
  if (value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min ? n : undefined;
}

export async function addToBuyItem(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireMember();
  const season = await getCurrentSeason();

  const name = field(formData, "name");
  const departmentId = field(formData, "department_id");
  if (!name) return { error: "Say what needs buying." };
  if (!departmentId) return { error: "Pick a department." };

  const quantity = optionalInt(field(formData, "quantity"), 1);
  if (quantity === undefined) return { error: "Quantity must be a whole number, 1 or more." };
  const leadTime = optionalInt(field(formData, "lead_time_days"), 0);
  if (leadTime === undefined) return { error: "Lead time must be a whole number of days." };
  const priceText = field(formData, "unit_price");
  const unitPrice = parsePounds(priceText);
  if (priceText && unitPrice === null) return { error: "Unit price must be an amount like 12.50." };

  const supabase = await createClient();
  const { error } = await supabase.from("to_buy_items").insert({
    season_id: season.id,
    name,
    department_id: departmentId,
    link: field(formData, "link"),
    quantity,
    unit_price_pence: unitPrice,
    part_number: field(formData, "part_number"),
    manufacturer: field(formData, "manufacturer"),
    shipped_from: field(formData, "shipped_from"),
    needed_by: field(formData, "needed_by") || null,
    lead_time_days: leadTime,
  });
  if (error) return { error: "Couldn't add it. Try again." };
  revalidatePath("/to-buy");
  return { message: `Added “${name}”.` };
}

/** Deletes the selected items. RLS only lets people delete what they're allowed to. */
export async function deleteToBuyItems(ids: string[]): Promise<FormState> {
  await requireMember();
  if (ids.length === 0) return { error: "Select at least one item." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("to_buy_items").delete().in("id", ids).select("id");
  if (error) return { error: "Couldn't delete them. Try again." };
  revalidatePath("/to-buy");
  const deleted = data?.length ?? 0;
  const skipped = ids.length - deleted;
  if (skipped > 0)
    return {
      error: `Deleted ${deleted}. ${skipped} ${skipped === 1 ? "wasn't" : "weren't"} yours to delete: only the Team Principal and the admin can delete other people's items.`,
    };
  return { message: deleted === 1 ? "Deleted 1 item." : `Deleted ${deleted} items.` };
}

/** Makes a draft request from the selected items and opens it. */
export async function createRequestFromToBuy(ids: string[]): Promise<FormState> {
  await requireMember();
  if (ids.length === 0) return { error: "Select at least one item." };
  const supabase = await createClient();
  const { data: requestId, error } = await supabase.rpc("create_request_from_to_buy", { p_item_ids: ids });
  if (error || !requestId) return { error: error?.message ?? "Couldn't create the request." };
  revalidatePath("/to-buy");
  redirect(`/requests/${requestId}/edit?from=to-buy`);
}
