import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Keep-alive check, called once a day by GitHub Actions. Free Supabase
 * projects pause after a week without activity; this makes a tiny query so
 * the database counts as active (important over the January exam break).
 */
export async function GET() {
  const { error } = await createAdminClient().from("seasons").select("id").limit(1);
  if (error) return NextResponse.json({ ok: false }, { status: 503 });
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
