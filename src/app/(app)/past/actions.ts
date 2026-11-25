"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/form";

export async function copyToToBuy(kind: "request" | "sponsored", id: string): Promise<FormState> {
  await requireMember();
  const supabase = await createClient();
  const { data, error } =
    kind === "request"
      ? await supabase.rpc("copy_request_to_to_buy", { p_request_id: id })
      : await supabase.rpc("copy_sponsored_item_to_to_buy", { p_sponsored_item_id: id });
  if (error) return { error: error.message };
  revalidatePath("/to-buy");
  return { message: `Copied ${data} item${data === 1 ? "" : "s"} to the to-buy wishlist.` };
}
