import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments, getSettings } from "@/lib/settings";
import { getSeasonRequests, type RequestRow } from "@/lib/requests";
import { remaining, summariseMoney } from "@/lib/money";
import { formatPence, formatShortDate, londonDay, londonToday } from "@/lib/format";
import { requestUrgency, sortByUrgency, URGENCY_CLASS, URGENCY_LABEL } from "@/lib/urgency";
import { ACTIVE_STATUSES, STATUS, type DisplayStatus } from "@/lib/status";
import { InfoTip, Notice } from "@/components/ui";
import { DraftsTable } from "./DraftsTable";
import { AutoSubmit } from "@/components/AutoSubmit";

const NOTICES: Record<string, string> = {
  "draft-deleted": "Draft deleted.",
  "password-updated": "Your password has been updated.",
};

/** The date column of the active list: what matters next for this request. */
function keyDateCell(r: RequestRow) {
  const sub = (text: string) => <div className="sub">{text}</div>;
  if (r.status === "ordered" && r.expected_arrival) {
    const arrived = r.display_status === "awaiting_proof";
    return (
      <>
        {arrived ? "Arrived" : "Arrives"} {formatShortDate(r.expected_arrival)}
        {r.needed_by && sub(`Needed ${formatShortDate(r.needed_by)}`)}
      </>
    );
  }
  if (r.order_by && ["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved"].includes(r.status))
    return <>Order by {formatShortDate(r.order_by)}</>;
  if (r.needed_by) return <>Needed {formatShortDate(r.needed_by)}</>;
  return <span className="muted">—</span>;
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const moneyDept = str("money");
  const fDept = str("dept");
  const fStatus = str("status");
  const onlyMine = str("mine") === "1";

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
  const active = requests.filter(
    (r) =>
      (ACTIVE_STATUSES as readonly string[]).includes(r.status) &&
      // Drafts are private working copies; they're listed under "Your drafts".
      r.status !== "draft" &&
      (!fDept || r.department_id === fDept) &&
      (!fStatus || r.display_status === fStatus) &&
      (!onlyMine || r.requester_id === me.id),
  );
  const sorted = sortByUrgency(active, today, settings.at_risk_days);
  const myDrafts = requests.filter((r) => r.status === "draft" && r.requester_id === me.id);

  const overdueCount = overdue ?? 0;
  const firstOverdue = requests.find((r) => r.requester_id === me.id && r.display_status === "awaiting_proof");
  const moneyDeptName = departments.find((d) => d.id === moneyDept)?.name;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="page-title">Dashboard</h1>
          <p className="muted">
            Season {season.name}
            {moneyDeptName && ` · ${moneyDeptName}`}
          </p>
        </div>
        {!season.readOnly && (
          <div className="flex flex-wrap gap-2">
            <Link className="btn" href="/to-buy">
              Add to to-buy list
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
              <span className="muted" style={{ fontSize: 13 }}>
                Budget
              </span>
              <strong style={{ fontSize: 17 }}>{money.budget == null ? "Not set" : formatPence(money.budget)}</strong>
              <InfoTip label="About the budget">
                How much money we have
              </InfoTip>
            </span>
            <form method="get" className="flex items-center gap-2">
              {fDept && <input type="hidden" name="dept" value={fDept} />}
              {fStatus && <input type="hidden" name="status" value={fStatus} />}
              {onlyMine && <input type="hidden" name="mine" value="1" />}
              <label htmlFor="money-dept" className="muted" style={{ fontSize: 13 }}>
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
          <MoneyCard label="Spent" value={formatPence(money.spent)} info="How much we have spent" />
          <MoneyCard label="Approved" value={formatPence(money.committed)} info="How much has been approved but not bought yet" />
        </div>
      </section>

      {/* ---------------- spend by department */}
      <section className="card flex flex-col gap-6" aria-labelledby="dept-h" style={{ padding: "26px 28px" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="dept-h" className="section-title">
            Spend by department
          </h2>
          <div className="muted flex flex-wrap gap-4" style={{ fontSize: 13 }}>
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
      <section aria-labelledby="active-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id="active-h" className="section-title">
              Active requests
            </h2>
          </div>
          <form method="get" className="flex flex-wrap items-center gap-2">
            {moneyDept && <input type="hidden" name="money" value={moneyDept} />}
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
              {(["submitted", "awaiting_supervisor", "changes_requested", "approved", "ordered", "awaiting_proof", "return_requested"] as DisplayStatus[]).map((s) => (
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
        </div>
        <div className="card tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Urgency</th>
                <th>Request</th>
                <th>Department</th>
                <th>Requested by</th>
                <th className="num">Total</th>
                <th>Key date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No active requests{fDept || fStatus || onlyMine ? " match these filters" : ""}.
                  </td>
                </tr>
              )}
              {sorted.map((r) => {
                const u = requestUrgency(r, today, settings.at_risk_days);
                const st = STATUS[r.display_status as DisplayStatus];
                return (
                  <tr key={r.id}>
                    <td>
                      <span className={URGENCY_CLASS[u]}>{URGENCY_LABEL[u]}</span>
                    </td>
                    <td>
                      <Link className="rowlink" href={`/requests/${r.id}`}>
                        {r.title}
                      </Link>
                      <div className="sub">
                        {r.ref} · {r.supplier_name}
                      </div>
                    </td>
                    <td>{r.department_name}</td>
                    <td>
                      {r.requester_name}
                      <div className="sub">{r.requester_role_label}</div>
                    </td>
                    <td className="num">{formatPence(r.total_pence)}</td>
                    <td>{keyDateCell(r)}</td>
                    <td>
                      <span className={st.pill}>{st.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Link href="/past" className="self-start" style={{ fontSize: 14 }}>
          See past requests
        </Link>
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
      <span style={{ fontWeight: 700, fontSize: 24 }}>{value}</span>
    </div>
  );
}
