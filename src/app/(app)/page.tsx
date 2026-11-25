import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments, getSettings } from "@/lib/settings";
import { getSeasonRequests } from "@/lib/requests";
import { remaining, summariseMoney } from "@/lib/money";
import { formatPence, formatShortDate, londonDay, londonToday } from "@/lib/format";
import { sortByUrgency } from "@/lib/urgency";
import { InfoTip, Notice } from "@/components/ui";
import { DraftsTable } from "./DraftsTable";
import { ActiveRequestsTable } from "./ActiveRequestsTable";
import { AutoSubmit } from "@/components/AutoSubmit";

const NOTICES: Record<string, string> = {
  "draft-deleted": "Draft deleted.",
  "password-updated": "Your password has been updated.",
};

/** Statuses shown on the dashboard: requests still waiting on someone (not approved or bought yet). */
const STILL_IN_REVIEW = ["submitted", "awaiting_supervisor", "changes_requested"] as const;

/** How many active requests the dashboard shows before "See more". */
const DASHBOARD_ROWS = 5;

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const moneyDept = str("money");

  const [season, departments, settings] = await Promise.all([getSelectedSeason(), getDepartments(), getSettings()]);
  const supabase = await createClient();
  const today = londonToday();
  const [requests, { data: budgets }, { data: funds }, { data: overdue }, { data: blocked }] = await Promise.all([
    getSeasonRequests(season.id),
    supabase.from("budgets").select("department_id, amount_pence").eq("season_id", season.id),
    supabase.from("sponsor_funds").select("amount_pence").eq("season_id", season.id),
    supabase.rpc("overdue_count", { p_member_id: me.id }),
    supabase.rpc("is_blocked", { p_member_id: me.id }),
  ]);

  // ---------------------------------------------------------------- money
  const budgetFor = (deptId: string) => budgets?.find((b) => b.department_id === deptId)?.amount_pence ?? null;
  const allBudgets = (budgets ?? []).reduce((s, b) => s + b.amount_pence, 0);
  const sponsorMoney = (funds ?? []).reduce((s, f) => s + f.amount_pence, 0);
  const money = summariseMoney(requests, {
    departmentId: moneyDept || null,
    departmentBudget: moneyDept ? budgetFor(moneyDept) : null,
    allBudgets,
    sponsorMoney,
  });
  const left = remaining(money);

  const deptBars = departments.map((d) => {
    const m = summariseMoney(requests, { departmentId: d.id, departmentBudget: budgetFor(d.id), allBudgets: 0, sponsorMoney: 0 });
    return { ...d, ...m };
  });

  // The Budget column only shows once at least one department has a budget.
  const anyBudget = deptBars.some((d) => d.budget != null);
  // A department with no budget is drawn against the largest budget (or, with
  // no budgets at all, the biggest spender) so the bars stay comparable.
  const largestBudget = Math.max(0, ...deptBars.map((d) => d.budget ?? 0));
  const largestUsed = Math.max(0, ...deptBars.map((d) => d.spent + d.committed));

  // ---------------------------------------------------------------- active list
  // Only the most urgent few here; the Active requests page has them all.
  // The dashboard only shows requests still going through approval. Once
  // approved or ordered, they're on the Active requests page, not here.
  const active = requests.filter((r) => (STILL_IN_REVIEW as readonly string[]).includes(r.status));
  const sorted = sortByUrgency(active, today, settings.at_risk_days);
  const mostUrgent = sorted.slice(0, DASHBOARD_ROWS);
  const myDrafts = requests.filter((r) => r.status === "draft" && r.requester_id === me.id);

  const overdueCount = overdue ?? 0;
  const firstOverdue = requests.find((r) => r.requester_id === me.id && r.display_status === "awaiting_proof");
  const moneyDeptName = departments.find((d) => d.id === moneyDept)?.name;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p style={{ fontSize: 19, fontWeight: 500, color: "var(--text)", marginBottom: 10 }}>Welcome back {me.display_name}</p>
          <h1 className="page-title">
            Dashboard
          </h1>
          <p className="muted">
            Season {season.name}
            {moneyDeptName && ` · ${moneyDeptName}`}
          </p>
        </div>
        {!season.readOnly && (
          <div className="flex flex-wrap gap-2">
            <Link className="btn" href="/to-buy">
              Add to to-buy wishlist
            </Link>
            <Link className="btn btn-primary" href="/requests/new">
              New request
            </Link>
          </div>
        )}
      </header>

      <Notice text={NOTICES[str("notice")]} />

      {!me.backup_email_confirmed_at && (
        <div role="status" className="banner banner-info">
          <p style={{ flex: "1 1 400px" }}>
            <strong>Confirm your backup email.</strong>{" "}
            {me.pending_backup_email
              ? `We sent a link to ${me.pending_backup_email}. Until it's confirmed you can only sign in with your uni email.`
              : "Add a backup email so you can still sign in after your uni email is closed."}
          </p>
          <Link className="btn" href="/settings">
            Settings
          </Link>
        </div>
      )}

      {blocked ? (
        <div role="alert" className="banner banner-danger">
          <p style={{ flex: "1 1 400px" }}>
            <strong>You can&apos;t submit new requests right now.</strong> {overdueCount} of your deliveries {overdueCount === 1 ? "is" : "are"} overdue for
            proof. Add a photo and get someone else to confirm it, or ask the Team Principal or the admin for an override. You can still write
            drafts.
          </p>
          {firstOverdue && (
            <Link className="btn" href={`/requests/${firstOverdue.id}`}>
              Add proof
            </Link>
          )}
        </div>
      ) : overdueCount > 0 ? (
        <div role="status" className="banner banner-warn">
          <p style={{ flex: "1 1 400px" }}>
            <strong>
              {overdueCount} of your deliveries {overdueCount === 1 ? "is" : "are"} overdue for proof.
            </strong>{" "}
            At {settings.overdue_cap}, you can&apos;t submit new requests until a photo is added and confirmed by someone else.
          </p>
          {firstOverdue && (
            <Link className="btn" href={`/requests/${firstOverdue.id}`}>
              Add proof
            </Link>
          )}
        </div>
      ) : null}

      {/* ---------------- money */}
      <section aria-labelledby="money-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="money-h" className="section-title">
            Money
          </h2>
          <div className="flex flex-wrap items-center gap-5">
            {/* The money we have to start with, shown once rather than as a card. */}
            <span className="inline-flex items-center gap-2">
              <span className="muted" style={{ fontSize: 14 }}>
                Budget
              </span>
              <strong style={{ fontSize: 18 }}>{money.budget == null ? "Not set" : formatPence(money.budget)}</strong>
              <InfoTip label="About the budget">
                How much money we have
              </InfoTip>
            </span>
            <form method="get" className="flex items-center gap-2">
              <label htmlFor="money-dept" className="muted" style={{ fontSize: 14 }}>
                Show
              </label>
              <select id="money-dept" name="money" className="inp" defaultValue={moneyDept} style={{ width: 200 }}>
                <option value="">All</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <AutoSubmit />
            </form>
          </div>
        </div>
        {/* Current balance = budget − spent. Nothing comes off until it's bought. */}
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          <MoneyCard
            label="Current balance"
            highlight
            value={left == null ? "—" : formatPence(left)}
            info="How much money we have left"
          />
          <MoneyCard label="Spent" value={formatPence(money.spent)} info="How much money we have spent" />
          <MoneyCard label="Approved" value={formatPence(money.committed)} info="How much has been approved but not bought yet" />
        </div>
      </section>

      {/* ---------------- spend by department */}
      <section className="card flex flex-col gap-6" aria-labelledby="dept-h" style={{ padding: "26px 28px" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="dept-h" className="section-title">
            Spend by department
          </h2>
          <div className="muted flex flex-wrap gap-4" style={{ fontSize: 14 }}>
            {[
              ["Spent", "var(--bar-spent)"],
              ["Approved", "var(--bar-committed)"],
            ].map(([label, colour]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span style={{ width: 12, height: 12, borderRadius: 3, background: colour }} />
                {label}
              </span>
            ))}
          </div>
        </div>
        <div
          className="grid items-center gap-x-8 gap-y-6"
          style={{ gridTemplateColumns: anyBudget ? "minmax(110px, 170px) minmax(0, 1fr) minmax(140px, 220px)" : "minmax(110px, 170px) minmax(0, 1fr)" }}
        >
          {anyBudget && [
            <span key="h-n" />,
            <span key="h-b" />,
            <span key="h-t" className="kicker text-right" style={{ marginBottom: -12 }}>
              Budget
            </span>,
          ]}
          {deptBars.map((d) => {
            const used = d.spent + d.committed;
            // A department's bar runs up to its budget.
            const scale = Math.max(d.budget ?? (largestBudget || largestUsed), used, 1);
            const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(1)}%`;
            // Red only when spent + committed (money that's gone or promised) is over budget.
            const over = d.budget != null && d.spent + d.committed > d.budget;
            return [
              <span key={`${d.id}-n`} style={{ fontWeight: 600 }}>
                {d.name}
              </span>,
              <div
                key={`${d.id}-b`}
                className="bar"
                role="img"
                aria-label={`${d.name}: spent ${formatPence(d.spent)}, approved ${formatPence(d.committed)}, ${d.budget == null ? "no budget" : `budget ${formatPence(d.budget)}`}`}
              >
                {/* The filled part, with its own rounded end. Segment widths are shares of it. */}
                {used > 0 && (
                  <div className="bar-fill" style={{ width: pct(used, scale) }}>
                    {d.spent > 0 && <div style={{ width: pct(d.spent, used), background: "var(--bar-spent)" }} />}
                    {d.committed > 0 && <div style={{ width: pct(d.committed, used), background: "var(--bar-committed)" }} />}
                  </div>
                )}
              </div>,
              anyBudget && (
                <span key={`${d.id}-t`} className="muted text-right" style={over ? { color: "var(--danger)" } : undefined}>
                  {d.budget == null ? "—" : `${formatPence(d.spent + d.committed)} of ${formatPence(d.budget)}`}
                </span>
              ),
            ];
          })}
        </div>
      </section>

      {/* ---------------- active requests */}
      <section aria-labelledby="active-h" className="flex flex-col gap-3" style={{ marginTop: 20 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="active-h" className="section-title" style={{ color: "var(--text)", fontWeight: 700 }}>
            Active requests
          </h2>
          {sorted.length > 0 && (
            <Link href="/active" style={{ fontSize: 15 }}>
              See more{sorted.length > DASHBOARD_ROWS ? ` (+${sorted.length - DASHBOARD_ROWS})` : ""}
            </Link>
          )}
        </div>
        <ActiveRequestsTable rows={mostUrgent} today={today} atRiskDays={settings.at_risk_days} emptyText="No active requests" />
      </section>

      {myDrafts.length > 0 && (
        <section aria-labelledby="drafts-h" className="flex flex-col gap-3">
          <h2 id="drafts-h" className="section-title">
            Your drafts
          </h2>
          <DraftsTable
            readOnly={season.readOnly}
            drafts={myDrafts.map((d) => ({
              id: d.id,
              title: d.title || "Untitled draft",
              department: d.department_name ?? "",
              total: formatPence(d.total_pence),
              updated: formatShortDate(londonDay(d.updated_at)),
            }))}
          />
        </section>
      )}
    </>
  );
}

/** One money figure, with an ⓘ in the top-right corner that explains it. */
function MoneyCard({ label, value, info, highlight }: { label: string; value: string; info: string; highlight?: boolean }) {
  return (
    <div className="card flex flex-col gap-1.5" style={{ padding: 16, borderColor: highlight ? "var(--primary)" : undefined }}>
      <div className="flex items-center justify-between gap-2">
        <span className="kicker">{label}</span>
        <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>
      </div>
      <span style={{ fontWeight: 700, fontSize: 25 }}>{value}</span>
    </div>
  );
}
