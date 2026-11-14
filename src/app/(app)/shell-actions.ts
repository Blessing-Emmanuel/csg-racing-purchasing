"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { SEASON_COOKIE } from "@/lib/season";

/** The sidebar season switcher. The choice is remembered in a cookie. */
export async function setSeason(formData: FormData) {
  await requireMember();
  const id = formData.get("season_id");
  if (typeof id === "string" && /^[0-9a-f-]{36}$/.test(id)) {
    (await cookies()).set(SEASON_COOKIE, id, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
  }
  revalidatePath("/", "layout");
}
