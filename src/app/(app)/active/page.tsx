import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments, getSettings } from "@/lib/settings";
import { getSeasonRequests } from "@/lib/requests";
import { londonToday } from "@/lib/format";
import { sortByUrgency } from "@/lib/urgency";
import { ACTIVE_STATUSES, STATUS, type DisplayStatus } from "@/lib/status";
import { PageHeader } from "@/components/ui";
import { AutoSubmit } from "@/components/AutoSubmit";
import { ActiveRequestsTable } from "../ActiveRequestsTable";

export const metadata: Metadata = { title: "Active requests" };

// Statuses you can filter by on this page (drafts are private, so not listed).
const FILTER_STATUSES: DisplayStatus[] = [
  "submitted",
  "awaiting_supervisor",
  "changes_requested",
  "approved",
  "ordered",
  "awaiting_proof",
  "return_requested",
];

/** Every active request this season, most urgent first, with filters. */
export default async function ActiveRequestsPage({ searchParams }: PageProps<"/active">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const fDept = str("dept");
  const fStatus = str("status");
  const onlyMine = str("mine") === "1";

  const [season, departments, settings] = await Promise.all([getSelectedSeason(), getDepartments(), getSettings()]);
  const today = londonToday();
  const requests = await getSeasonRequests(season.id);

  const active = requests.filter(
    (r) =>
      (ACTIVE_STATUSES as readonly string[]).includes(r.status) &&
      r.status !== "draft" &&
      (!fDept || r.department_id === fDept) &&
      (!fStatus || r.display_status === fStatus) &&
      (!onlyMine || r.requester_id === me.id),
  );
  const sorted = sortByUrgency(active, today, settings.at_risk_days);
  const filtered = Boolean(fDept || fStatus || onlyMine);

  return (
    <>
      <PageHeader title="Active requests" subtitle={`Season ${season.name}`} />
      <section aria-label="Active requests" className="flex flex-col gap-3">
        <form method="get" className="flex flex-wrap items-center gap-2">
          <label htmlFor="f-dept" className="sr-only-label">
            Department
          </label>
          <select id="f-dept" name="dept" className="inp" defaultValue={fDept} style={{ width: 170 }}>
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <label htmlFor="f-status" className="sr-only-label">
            Status
          </label>
          <select id="f-status" name="status" className="inp" defaultValue={fStatus} style={{ width: 190 }}>
            <option value="">All statuses</option>
            {FILTER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2" style={{ minHeight: 44 }}>
            <input type="checkbox" name="mine" value="1" className="chk" defaultChecked={onlyMine} />
            Only mine
          </label>
          <AutoSubmit />
        </form>
        <ActiveRequestsTable
          rows={sorted}
          today={today}
          atRiskDays={settings.at_risk_days}
          emptyText={filtered ? "No active requests match these filters" : "No active requests"}
        />
        <Link href="/past" className="self-start" style={{ fontSize: 14 }}>
          See past requests
        </Link>
      </section>
    </>
  );
}
