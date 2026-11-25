import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { getRate, isCurrency } from "@/lib/fx";

/**
 * Sets today's exchange rate on a request priced in another currency. Called
 * on submit (locks the rate for approval) and when it's marked ordered.
 */
export async function refreshRate(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<string | null> {
  const { data: r } = await supabase.from("requests").select("currency").eq("id", id).single();
  if (!r || r.currency === "GBP" || !isCurrency(r.currency)) return null;
  const fx = await getRate(r.currency);
  if (!fx) return "Couldn't get today's exchange rate. Try again in a moment.";
  const { error } = await supabase.rpc("set_exchange_rate", { p_request_id: id, p_rate: fx.rate, p_rate_date: fx.date });
  return error ? error.message : null;
}
