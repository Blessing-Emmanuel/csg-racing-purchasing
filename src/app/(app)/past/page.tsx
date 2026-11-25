import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments, getMembers } from "@/lib/settings";
import { getSeasonRequests } from "@/lib/requests";
import { formatPence, formatShortDate, londonDay, roleLabel } from "@/lib/format";
import { PAST_STATUSES, STATUS, type DisplayStatus } from "@/lib/status";
import { PageHeader } from "@/components/ui";
import { CopyButton } from "./CopyButton";
import { AutoSubmit } from "@/components/AutoSubmit";

export const metadata: Metadata = { title: "Past requests" };

type Row = {
  key: string;
  kind: "request" | "sponsored";
  id: string;
  href: string | null;
  title: string;
  ref: string | null;
  supplier: string | null;
  departmentId: string | null;
  department: string | null;
  requesterId: string;
  requesterName: string;
  requesterRole: string;
  total: number;
  closed: string | null;
  status: DisplayStatus;
  outcomeNote: string | null;
  sponsored: boolean;
  search: string;
};

export default async function PastRequestsPage({ searchParams }: PageProps<"/past">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const q = str("q").toLowerCase();
  const outcome = str("status");
  const dept = str("dept");
  const by = str("by");

  const [season, departments, members] = await Promise.all([getSelectedSeason(), getDepartments(), getMembers()]);
  const supabase = await createClient();
  const [requests, { data: rejections }, { data: sponsored }] = await Promise.all([
    getSeasonRequests(season.id),
    supabase
      .from("reviews")
      .select("request_id, created_at, reviewer:members(full_name, role, title, department:departments(name))")
      .eq("decision", "reject")
      .not("request_id", "is", null),
    supabase
      .from("sponsored_items")
      .select("*, supplier:suppliers(name), department:departments(name), logger:members!sponsored_items_logged_by_fkey(full_name, role, title, department:departments(name))")
      .eq("season_id", season.id)
      .eq("kind", "full"),
  ]);
  const rejectedBy = new Map((rejections ?? []).map((x) => [x.request_id, x.reviewer]));

  const rows: Row[] = [
    ...requests
      .filter((r) => (PAST_STATUSES as readonly string[]).includes(r.status))
      .map((r): Row => {
        const reviewer = rejectedBy.get(r.id);
        return {
          key: r.id,
          kind: "request",
          id: r.id,
          href: `/requests/${r.id}`,
          title: r.title,
          ref: r.ref,
          supplier: r.supplier_name,
          departmentId: r.department_id,
          department: r.department_name,
          requesterId: r.requester_id,
          requesterName: r.requester_name,
          requesterRole: r.requester_role_label,
          total: r.total_pence,
          closed: r.closed_at,
          status: r.status as DisplayStatus,
          outcomeNote:
            r.status === "rejected" && reviewer
              ? `By ${reviewer.full_name} (${roleLabel({ role: reviewer.role, department_name: reviewer.department?.name, title: reviewer.title })})`
              : r.status === "returned" && r.refund_pence != null
                ? `Refund ${formatPence(r.refund_pence)}`
                : null,
          sponsored: r.sponsorship === "partial",
          search: `${r.title} ${r.ref} ${r.supplier_name} ${r.item_names}`.toLowerCase(),
        };
      }),
    // Fully sponsored items show here too, as delivered, with a "Sponsored" tag.
    ...(sponsored ?? []).map(
      (s): Row => ({
        key: s.id,
        kind: "sponsored",
        id: s.id,
        href: "/sponsorship",
        title: s.title,
        ref: s.ref,
        supplier: s.supplier?.name ?? null,
        departmentId: s.department_id,
        department: s.department?.name ?? null,
        requesterId: s.logged_by,
        requesterName: s.logger?.full_name ?? "",
        requesterRole: s.logger ? roleLabel({ role: s.logger.role, department_name: s.logger.department?.name, title: s.logger.title }) : "",
        total: 0,
        closed: s.created_at,
        status: "delivered",
        outcomeNote: null,
        sponsored: true,
        search: `${s.title} ${s.ref} ${s.supplier?.name} ${JSON.stringify(s.items)}`.toLowerCase(),
      }),
    ),
  ]
    .filter(
      (r) =>
        (!q || r.search.includes(q)) &&
        (!outcome || r.status === outcome) &&
        (!dept || r.departmentId === dept) &&
        (!by || (by === "me" ? r.requesterId === me.id : r.requesterId === by)),
    )
    .sort((a, b) => (b.closed ?? "").localeCompare(a.closed ?? ""));

  const total = requests.filter((r) => (PAST_STATUSES as readonly string[]).includes(r.status)).length + (sponsored?.length ?? 0);

  return (
    <>
      <PageHeader title="Past requests" subtitle="Delivered, rejected, cancelled and returned requests. Nothing that was submitted is ever deleted." />

      <form method="get" className="flex flex-wrap gap-2">
        <label htmlFor="f-search" className="sr-only-label">
          Search
        </label>
        <input id="f-search" name="q" className="inp" placeholder="Search requests or items" defaultValue={str("q")} style={{ flex: "1 1 240px", width: "auto" }} />
        <label htmlFor="f-status" className="sr-only-label">
          Outcome
        </label>
        <select id="f-status" name="status" className="inp" defaultValue={outcome} style={{ width: 170 }}>
          <option value="">All outcomes</option>
          {PAST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS[s].label}
            </option>
          ))}
        </select>
        <label htmlFor="f-dept" className="sr-only-label">
          Department
        </label>
        <select id="f-dept" name="dept" className="inp" defaultValue={dept} style={{ width: 170 }}>
          <option value="">All</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <label htmlFor="f-person" className="sr-only-label">
          Requested by
        </label>
        <select id="f-person" name="by" className="inp" defaultValue={by} style={{ width: 200 }}>
          <option value="">Anyone</option>
          <option value="me">Me</option>
          {members
            .filter((m) => m.full_name && m.id !== me.id)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({roleLabel(m)})
              </option>
            ))}
        </select>
        <button type="submit" className="btn">
          Search
        </button>
        <AutoSubmit />
      </form>

      <div className="card tblwrap" data-tour="past-list">
        <table className="tbl">
          <thead>
            <tr>
              <th>Request</th>
              <th>Department</th>
              <th>Requested by</th>
              <th className="num">Total</th>
              <th>Closed</th>
              <th>Outcome</th>
              <th>
                <span className="sr-only-label">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Nothing here yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.href ? (
                    <Link className="rowlink" href={r.href}>
                      {r.title}
                    </Link>
                  ) : (
                    r.title
                  )}{" "}
                  {r.sponsored && <span className="tag">Sponsored</span>}
                  <div className="sub">
                    {r.ref} · {r.supplier}
                  </div>
                </td>
                <td>{r.department}</td>
                <td>
                  {r.requesterName}
                  <div className="sub">{r.requesterRole}</div>
                </td>
                <td className="num">{formatPence(r.total)}</td>
                <td>{r.closed ? formatShortDate(londonDay(r.closed)) : "—"}</td>
                <td>
                  <span className={STATUS[r.status].pill}>{STATUS[r.status].label}</span>
                  {r.outcomeNote && (
                    <div className="sub" style={{ marginTop: 4 }}>
                      {r.outcomeNote}
                    </div>
                  )}
                </td>
                <td>
                  <CopyButton kind={r.kind} id={r.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        Showing {rows.length} of {total} · Season {season.name}. Switch season in the sidebar to see older ones.
      </p>
    </>
  );
}
