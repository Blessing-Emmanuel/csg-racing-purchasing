import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyOverdue } from "@/lib/notify";
import { londonToday } from "@/lib/format";

/**
 * Daily job (called by the GitHub Actions workflow): emails the requester of
 * every delivery that has become overdue for proof. Each request is reminded
 * once; changing its expected arrival resets that.
 *
 * Needs `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: due } = await admin
    .from("requests")
    .select("id")
    .eq("status", "ordered")
    .lt("expected_arrival", londonToday())
    .is("overdue_reminded_at", null);

  for (const r of due ?? []) {
    await notifyOverdue(r.id);
    await admin.from("requests").update({ overdue_reminded_at: new Date().toISOString() }).eq("id", r.id);
  }
  return NextResponse.json({ reminded: due?.length ?? 0 });
}
