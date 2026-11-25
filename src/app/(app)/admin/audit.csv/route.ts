import { NextResponse, type NextRequest } from "next/server";
import { getCurrentMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { auditItem, csvField, describeAudit } from "@/lib/audit";
import { formatDateTime, roleLabel } from "@/lib/format";

/**
 * Admin → Audit log → Export CSV. Uses the admin's own session, so RLS still
 * decides what can be read (only the admin can read the audit log).
 */
export async function GET(request: NextRequest) {
  const me = await getCurrentMember();
  if (!me?.is_admin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const who = request.nextUrl.searchParams.get("who") ?? "";
  const supabase = await createClient();
  const header = ["When", "Who", "Role", "What", "Item", "Table", "Record", "Field", "Old value", "New value"];
  const lines = [header.join(",")];

  // Read in pages so a long log doesn't hit the API's row limit.
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    let q = supabase
      .from("audit_log")
      .select("*, actor:members(full_name, role, title, department:departments(name))")
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (who === "system") q = q.is("actor_id", null);
    else if (who) q = q.eq("actor_id", who);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: "Couldn't read the audit log" }, { status: 500 });
    for (const a of data ?? []) {
      lines.push(
        [
          formatDateTime(a.created_at),
          a.actor?.full_name ?? "System",
          a.actor ? roleLabel({ role: a.actor.role, department_name: a.actor.department?.name, title: a.actor.title }) : "",
          describeAudit(a),
          auditItem(a),
          a.table_name,
          a.record_id,
          a.field,
          a.old_value,
          a.new_value,
        ]
          .map(csvField)
          .join(","),
      );
    }
    if (!data || data.length < pageSize) break;
  }

  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
