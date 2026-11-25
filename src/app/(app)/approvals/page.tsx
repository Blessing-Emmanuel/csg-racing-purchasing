import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getMembers, getSettings } from "@/lib/settings";
import { getSeasonRequests, type RequestRow } from "@/lib/requests";
import { formatDate, formatPence, formatShortDate, londonDay, londonToday, plural, roleLabel } from "@/lib/format";
import { requestUrgency, sortByUrgency, URGENCY_CLASS, URGENCY_LABEL } from "@/lib/urgency";
import { STATUS } from "@/lib/status";
import { claimStatusLabel } from "@/lib/claims";
import { PageHeader } from "@/components/ui";
import { OverrideButton } from "./OverrideButton";

export const metadata: Metadata = { title: "Approvals" };

type Tab = { key: string; label: string; count: number; primary?: boolean };

/**
 * The Team Principal's and the supervisor's queues. Each tab is a link
 * (?tab=...), so it works without JavaScript and survives a refresh.
 */
export default async function ApprovalsPage({ searchParams }: PageProps<"/approvals">) {
  const me = await requireMember();
  if (!me.is_team_principal && !me.is_supervisor) redirect("/");
  const params = await searchParams;
  const [season, settings, members] = await Promise.all([getSelectedSeason(), getSettings(), getMembers()]);
  const today = londonToday();
  const all = await getSeasonRequests(season.id);
  const supabase = await createClient();
  const { data: claims } = await supabase
    .from("reimbursement_claims")
    .select("*, claimant:members!reimbursement_claims_claimant_id_fkey(full_name, role, department:departments(name)), department:departments(name)")
    .eq("season_id", season.id)
    .order("submitted_at");

  const notMine = (r: RequestRow) => r.requester_id !== me.id;
  const tp = me.is_team_principal;

  const waiting = sortByUrgency(all.filter((r) => notMine(r) && r.status === (tp ? "submitted" : "awaiting_supervisor")), today, settings.at_risk_days);
  const toOrder = tp ? [] : sortByUrgency(all.filter((r) => r.status === "approved"), today, settings.at_risk_days);
  const sentBack = all.filter((r) => r.status === "changes_requested" && r.changes_requested_stage === (tp ? "team_principal" : "supervisor"));
  const returns = all.filter(
    (r) => r.status === "return_requested" && notMine(r) && (tp ? r.requester_role !== "team_principal" : r.requester_role === "team_principal"),
  );
  const claimQueue = (claims ?? []).filter(
    (c) =>
      c.claimant_id !== me.id &&
      (tp ? c.status === "submitted" : c.status === "awaiting_supervisor" || (c.status === "approved" && !!c.receipt_path)),
  );

  const tabs: Tab[] = [
    { key: "waiting", label: "Waiting for you", count: waiting.length, primary: true },
    ...(tp ? [] : [{ key: "order", label: "Ready to order", count: toOrder.length, primary: true }]),
    { key: "changes", label: "Sent back for changes", count: sentBack.length },
    { key: "claims", label: "Reimbursement claims", count: claimQueue.length },
    { key: "returns", label: "Return requests", count: returns.length },
  ];
  const tab = tabs.find((t) => t.key === params.tab)?.key ?? "waiting";

  const { data: blocked } = await supabase.rpc("blocked_members");
  const memberById = new Map(members.map((m) => [m.id, m]));

  const requestCard = (r: RequestRow, action: { label: string; primary?: boolean }, extraMeta?: string[]) => {
    const u = requestUrgency(r, today, settings.at_risk_days);
    const keyDate = r.order_by && ["submitted", "awaiting_supervisor", "approved"].includes(r.status) ? `Order by ${formatShortDate(r.order_by)}` : r.needed_by ? `Needed ${formatShortDate(r.needed_by)}` : "No date set";
    return (
      <div key={r.id} className="card rq">
        <div className="flex flex-col gap-1.5" style={{ flex: "1 1 420px" }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={URGENCY_CLASS[u]}>{URGENCY_LABEL[u]}</span>
            <span style={{ fontWeight: 600, fontSize: 17 }}>{r.title}</span>
            <span className="muted" style={{ fontSize: 14 }}>
              {r.ref}
            </span>
          </div>
          <div className="meta">
            <span>{r.department_name}</span>
            <span>
              {r.requester_name} ({r.requester_role_label})
            </span>
            <span>{r.supplier_name}</span>
            <span>{plural(r.item_count, "item")}</span>
            <span>{keyDate}</span>
            {r.submitted_at && <span>Submitted {formatShortDate(londonDay(r.submitted_at))}</span>}
            {r.sponsorship === "sponsor_money" && <span>Sponsor money</span>}
            {extraMeta?.map((m) => <span key={m}>{m}</span>)}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span style={{ fontWeight: 700, fontSize: 17 }}>{formatPence(r.total_pence)}</span>
          <Link className={action.primary ? "btn btn-primary" : "btn"} href={`/requests/${r.id}`}>
            {action.label}
          </Link>
        </div>
      </div>
    );
  };

  const empty = (text: string) => (
    <p className="card muted" style={{ padding: 18 }}>
      {text}
    </p>
  );

  return (
    <>
      <PageHeader
        title="Approvals"
        subtitle={
          tp
            ? "Team Principal Approval comes first. Nothing reaches Supervisor Approval until you've approved it."
            : "Supervisor Approval is the second approval. After that, you place the order on the team card."
        }
      />

      <nav className="tabs" aria-label="Approval queues">
        {tabs.map((t) => (
          <Link key={t.key} href={`/approvals?tab=${t.key}`} className={tab === t.key ? "on" : undefined} aria-current={tab === t.key ? "page" : undefined}>
            {t.label} <span className={t.primary && t.count ? "count" : "count grey"}>{t.count}</span>
          </Link>
        ))}
      </nav>

      <div className="flex flex-col gap-2.5">
        {tab === "waiting" && (
          <>
            <p className="muted" style={{ fontSize: 14 }}>
              Sorted by urgency
            </p>
            {waiting.length ? waiting.map((r) => requestCard(r, { label: "Review", primary: true })) : empty("Nothing is waiting for your review.")}
          </>
        )}
        {tab === "order" && (toOrder.length ? toOrder.map((r) => requestCard(r, { label: "Order", primary: true })) : empty("Nothing is waiting to be ordered."))}
        {tab === "changes" &&
          (sentBack.length
            ? sentBack.map((r) => (
                <div key={r.id} className="card rq">
                  <div className="flex flex-col gap-1.5" style={{ flex: "1 1 420px" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={STATUS.changes_requested.pill}>Changes requested</span>
                      <span style={{ fontWeight: 600, fontSize: 17 }}>{r.title}</span>
                      <span className="muted" style={{ fontSize: 14 }}>
                        {r.ref}
                      </span>
                    </div>
                    <div className="meta">
                      <span>
                        {r.requester_name} ({r.requester_role_label}) is fixing it
                      </span>
                      <span>Comes back to you when resubmitted</span>
                    </div>
                  </div>
                  <Link className="btn" href={`/requests/${r.id}`}>
                    View
                  </Link>
                </div>
              ))
            : empty("Nothing is waiting for changes."))}
        {tab === "claims" &&
          (claimQueue.length
            ? claimQueue.map((c) => (
                <div key={c.id} className="card rq">
                  <div className="flex flex-col gap-1.5" style={{ flex: "1 1 420px" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="pill s-progress">{claimStatusLabel(c.status, !!c.receipt_path, c.paid_on)}</span>
                      <span style={{ fontWeight: 600, fontSize: 17 }}>{c.item}</span>
                      <span className="muted" style={{ fontSize: 14 }}>
                        {c.ref}
                      </span>
                    </div>
                    <div className="meta">
                      <span>
                        {c.claimant?.full_name} ({c.claimant ? roleLabel({ role: c.claimant.role, department_name: c.claimant.department?.name }) : ""})
                      </span>
                      <span>{c.already_bought ? `Already bought on ${formatDate(c.bought_on)}` : `Planning to buy on ${formatDate(c.bought_on)}`}</span>
                      <span>{c.receipt_path ? "Receipt attached" : "No receipt yet"}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span style={{ fontWeight: 700, fontSize: 17 }}>{formatPence(c.price_pence)}</span>
                    <Link className="btn btn-primary" href={`/reimbursements?claim=${c.id}`}>
                      Review
                    </Link>
                  </div>
                </div>
              ))
            : empty("No claims are waiting for you."))}
        {tab === "returns" &&
          (returns.length ? returns.map((r) => requestCard(r, { label: "Review", primary: true })) : empty("No return requests."))}
      </div>

      <section className="card sec" aria-labelledby="blk-h">
        <h2 id="blk-h">Blocked from submitting</h2>
        <p className="muted" style={{ fontSize: 14 }}>
          People with {settings.overdue_cap} or more overdue deliveries that have no confirmed proof. You or the admin can override.
        </p>
        {(blocked ?? []).length === 0 && <p className="muted">Nobody is blocked.</p>}
        {(blocked ?? []).map((b) => {
          const m = memberById.get(b.member_id);
          return (
            <div key={b.member_id} className="flex flex-wrap items-center justify-between gap-3" style={{ padding: "12px 14px", borderRadius: 8, background: "var(--bg)" }}>
              <span>
                <strong>{m?.full_name}</strong> ({m ? roleLabel(m) : ""}) · {plural(b.overdue, "overdue proof")} ({b.refs.join(", ")})
                {b.override_until && <span className="muted"> · override until {formatDate(londonDay(b.override_until))}</span>}
              </span>
              {tp && !b.override_until && <OverrideButton memberId={b.member_id} />}
            </div>
          );
        })}
      </section>
    </>
  );
}

