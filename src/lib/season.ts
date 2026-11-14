import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const SEASON_COOKIE = "season";

export type Season = { id: string; name: string; is_current: boolean };

export type SelectedSeason = Season & {
  /** Past seasons are read-only: pages hide their buttons, and the database refuses writes. */
  readOnly: boolean;
};

/** All seasons, newest first. */
export const getSeasons = cache(async (): Promise<Season[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("seasons").select("id, name, is_current").order("name", { ascending: false });
  return data ?? [];
});

/**
 * The season picked in the sidebar switcher (stored in a cookie), or the
 * current season if nothing valid is picked.
 */
export const getSelectedSeason = cache(async (): Promise<SelectedSeason> => {
  const seasons = await getSeasons();
  const picked = (await cookies()).get(SEASON_COOKIE)?.value;
  const season = seasons.find((s) => s.id === picked) ?? seasons.find((s) => s.is_current) ?? seasons[0];
  if (!season) throw new Error("No seasons exist. Run the seed, or create one in the database.");
  return { ...season, readOnly: !season.is_current };
});

/** The current season (always the one new things are created in). */
export const getCurrentSeason = cache(async (): Promise<Season> => {
  const seasons = await getSeasons();
  const season = seasons.find((s) => s.is_current);
  if (!season) throw new Error("No current season is set.");
  return season;
});

export type NewSeasonInfo = { suggested: string; toBuyCount: number; undeliveredCount: number };

/**
 * What the "start a new season" form needs: the next season's name
 * (2026/27 → 2027/28) and how much would be carried over.
 */
export async function getNewSeasonInfo(): Promise<NewSeasonInfo> {
  const season = await getCurrentSeason();
  const supabase = await createClient();
  const [{ data: toBuy }, { count: undelivered }] = await Promise.all([
    supabase.from("to_buy_items").select("id, request:requests(status)").eq("season_id", season.id),
    supabase.from("requests").select("id", { count: "exact", head: true }).eq("season_id", season.id).eq("status", "ordered"),
  ]);
  const start = Number(season.name.slice(0, 4));
  return {
    suggested: `${start + 1}/${String((start + 2) % 100).padStart(2, "0")}`,
    // Open = not in a request, or only in a draft.
    toBuyCount: (toBuy ?? []).filter((t) => !t.request || t.request.status === "draft").length,
    undeliveredCount: undelivered ?? 0,
  };
}
