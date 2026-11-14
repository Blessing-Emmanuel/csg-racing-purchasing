import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCurrentSeason, getSeasons } from "@/lib/season";
import { getDepartments, getMembers, getSettings } from "@/lib/settings";
import { formatPence, formatShortDate, formatShortDateTime, londonDay, penceToInput, plural, roleLabel } from "@/lib/format";
import { auditItem, describeAudit } from "@/lib/audit";
import { PageHeader } from "@/components/ui";
import { OverrideButton } from "../approvals/OverrideButton";
import {
  AddDepartmentButton,
  AddSupplierButton,
  BudgetsForm,
  InviteButton,
  MemberActions,
  NewSeasonForm,
  RulesForm,
  SupplierEdit,
  TransferAdminButton,
} from "./AdminForms";

export const metadata: Metadata = { title: "Admin" };

const AUDIT_PAGE = 100;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const me = await requireAdmin();
  const params = await searchParams;
  const who = typeof params.who === "string" ? params.who : "";
  const limit = Math.min(Number(params.limit) || AUDIT_PAGE, 5000);

  const [season, seasons, departments, members, settings] = await Promise.all([
    getCurrentSeason(),
    getSeasons(),
    getDepartments(),
    getMembers(),
    getSettings(),
  ]);
  const supabase = await createClient();

  let auditQuery = supabase
    .from("audit_log")
    .select("*, actor:members(full_name, role, department:departments(name))")
    .order("id", { ascending: false })
    .limit(limit);
  if (who === "system") auditQuery = auditQuery.is("actor_id", null);
  else if (who) auditQuery = auditQuery.eq("actor_id", who);

  const [{ data: memberRows }, { data: invites }, { data: budgets }, { data: suppliers }, { data: requests }, { data: funds }, { data: toBuy }, { data: blocked }, { data: audit }] =
    await Promise.all([
      supabase.from("members").select("id, backup_email_confirmed_at, pending_backup_email, department_id, created_at").order("created_at"),
      supabase.from("invites").select("member_id, created_at, used_at, expires_at").order("created_at", { ascending: false }),
      supabase.from("budgets").select("department_id, amount_pence").eq("season_id", season.id),
      supabase.from("suppliers").select("*").order("name"),
      supabase.from("requests").select("supplier_id, status, sponsorship, sponsor_amount_pence, season_id"),
      supabase.from("sponsor_funds").select("supplier_id, amount_pence").eq("season_id", season.id),
      supabase.from("to_buy_items").select("id, request:requests(status)").eq("season_id", season.id),
      supabase.rpc("blocked_members"),
      auditQuery,
    ]);

  const extra = new Map((memberRows ?? []).map((m) => [m.id, m]));
  const latestInvite = (id: string) => (invites ?? []).find((i) => i.member_id === id);
  const memberById = new Map(members.map((m) => [m.id, m]));

  // Members: active people first (signed up, then invited), inactive last.
  const people = [...members].sort((a, b) => Number(b.active) - Number(a.active) || Number(!!b.auth_user_id) - Number(!!a.auth_user_id));

  // Departments: who heads each one.
  const deptRows = departments.map((d) => {
    const head = members.find((m) => m.active && m.role === "head" && extra.get(m.id)?.department_id === d.id && m.auth_user_id);
    const b = budgets?.find((x) => x.department_id === d.id);
    return { id: d.id, name: d.name, head: head?.full_name ?? "", budget: b ? penceToInput(b.amount_pence) : "" };
  });

  // Suppliers: how often used, and what a sponsor has left this season.
  const used = (id: string) => (requests ?? []).filter((r) => r.supplier_id === id && r.status !== "draft").length;
  const left = (id: string) =>
    (funds ?? []).filter((f) => f.supplier_id === id).reduce((n, f) => n + f.amount_pence, 0) -
    (requests ?? [])
      .filter((r) => r.supplier_id === id && r.season_id === season.id && r.sponsorship === "sponsor_money" && ["approved", "ordered", "delivered", "return_requested"].includes(r.status))
      .reduce((n, r) => n + r.sponsor_amount_pence, 0);

  const openToBuy = (toBuy ?? []).filter((t) => !t.request || t.request.status === "draft").length;
  const undelivered = (requests ?? []).filter((r) => r.season_id === season.id && r.status === "ordered").length;
  const [y] = season.name.split("/").map(Number);
  const suggested = `${y + 1}/${String((y + 2) % 100).padStart(2, "0")}`;

  const statusPill = (m: (typeof members)[number]) => {
    if (!m.active) return <span className="pill s-draft">Inactive</span>;
    if (!m.auth_user_id) return <span className="pill s-draft">Invited</span>;
    return <span className="pill s-approved">Active</span>;
  };
  const roleTags = (m: (typeof members)[number]) => (
    <>
      {m.is_admin && <span className="tag">Admin</span>} {m.role === "team_principal" && <span className="tag">1st approval</span>}
      {m.role === "supervisor" && (
        <>
          <span className="tag">2nd approval</span> <span className="tag">Buyer</span>
        </>
      )}{" "}
      {m.is_finance && <span className="tag">Finance</span>}
    </>
  );

  return (
    <>
      <PageHeader title="Admin" subtitle="Only the admin sees this page. It controls the app itself, not request approvals." />

      {/* ---------------- members */}
      <section className="card sec" aria-labelledby="mem-h">
        <div className="sechead">
          <h2 id="mem-h">Members</h2>
          <div className="flex flex-wrap gap-2">
            <TransferAdminButton
              candidates={members.filter((m) => m.active && m.auth_user_id && m.id !== me.id).map((m) => ({ id: m.id, label: `${m.full_name} (${roleLabel(m)})` }))}
            />
            <InviteButton departments={departments} />
          </div>
        </div>
        <div className="tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Uni email</th>
                <th>Backup email</th>
                <th>Status</th>
                <th>
                  <span className="sr-only-label">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((m) => {
                const x = extra.get(m.id);
                const invite = latestInvite(m.id);
                return (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600, color: m.active ? undefined : "var(--muted)" }}>{m.full_name ?? <span className="muted">Not signed up yet</span>}</td>
                    <td>
                      {roleLabel(m)} {roleTags(m)}
                    </td>
                    <td className="mono">{m.uni_email}</td>
                    <td>
                      {!m.auth_user_id ? (
                        <span className="muted">{invite ? `Invite sent ${formatShortDate(londonDay(invite.created_at))}` : "Not invited"}</span>
                      ) : x?.backup_email_confirmed_at ? (
                        <span className="pill s-approved">Confirmed</span>
                      ) : (
                        <span className="pill s-changes">Not confirmed</span>
                      )}
                    </td>
                    <td>{statusPill(m)}</td>
                    <td>
                      <MemberActions
                        isMe={m.id === me.id}
                        departments={departments}
                        member={{
                          id: m.id,
                          full_name: m.full_name,
                          role: m.role,
                          department_id: x?.department_id ?? null,
                          is_finance: m.is_finance,
                          is_admin: m.is_admin,
                          active: m.active,
                          signedUp: !!m.auth_user_id,
                          backupConfirmed: !!x?.backup_email_confirmed_at,
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          Edit changes role, department and flags. &ldquo;Use backup email&rdquo; switches someone&apos;s sign-in to their backup when their uni email is closed. Inactive
          members can&apos;t sign in, but everything they submitted stays.
        </p>
      </section>

      {/* ---------------- blocked */}
      {(blocked ?? []).length > 0 && (
        <section className="card sec" aria-labelledby="blk-h">
          <h2 id="blk-h">Blocked from submitting</h2>
          {(blocked ?? []).map((b) => {
            const m = memberById.get(b.member_id);
            return (
              <div key={b.member_id} className="flex flex-wrap items-center justify-between gap-3" style={{ padding: "12px 14px", borderRadius: 8, background: "var(--bg)" }}>
                <span>
                  <strong>{m?.full_name}</strong> ({m ? roleLabel(m) : ""}) · {plural(b.overdue, "overdue proof")} ({b.refs.join(", ")})
                  {b.override_until && <span className="muted"> · override until {formatShortDate(londonDay(b.override_until))}</span>}
                </span>
                {!b.override_until && <OverrideButton memberId={b.member_id} />}
              </div>
            );
          })}
        </section>
      )}

      {/* ---------------- departments and budgets */}
      <section className="card sec" aria-labelledby="bud-h">
        <div className="sechead">
          <h2 id="bud-h">Departments and budgets · {season.name}</h2>
          <AddDepartmentButton />
        </div>
        <BudgetsForm rows={deptRows} />
      </section>

      {/* ---------------- suppliers */}
      <section className="card sec" aria-labelledby="sup-h">
        <div className="sechead">
          <h2 id="sup-h">Suppliers</h2>
          <AddSupplierButton />
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          New suppliers typed into a request are added here automatically. Marking one as a sponsor fills in the sponsorship section whenever it&apos;s picked.
        </p>
        <div className="tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Sponsor</th>
                <th>Default sponsorship</th>
                <th>Used</th>
                <th>
                  <span className="sr-only-label">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(suppliers ?? []).map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.name}</td>
                  <td>{s.is_sponsor ? <span className="tag">Sponsor</span> : "No"}</td>
                  <td>
                    {!s.is_sponsor || s.default_sponsorship === "none" ? (
                      <span className="muted">—</span>
                    ) : s.default_sponsorship === "money" ? (
                      `Money · ${formatPence(left(s.id))} left`
                    ) : (
                      `Partial${s.default_discount_percent ? ` · ${Number(s.default_discount_percent)}% discount` : ""}`
                    )}
                  </td>
                  <td>{plural(used(s.id), "request")}</td>
                  <td>
                    <SupplierEdit
                      supplier={{ ...s, default_discount_percent: s.default_discount_percent == null ? null : Number(s.default_discount_percent) }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap gap-4">
        {/* ---------------- seasons */}
        <section className="card sec" aria-labelledby="sea-h" style={{ flex: "1 1 380px" }}>
          <div className="sechead">
            <h2 id="sea-h">Seasons</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <strong>{season.name}</strong>
            <span className="pill s-approved">Current</span>
            {seasons.filter((s) => !s.is_current).length > 0 && (
              <span className="muted">
                · {seasons
                  .filter((s) => !s.is_current)
                  .map((s) => s.name)
                  .join(", ")}{" "}
                read-only
              </span>
            )}
          </div>
          <NewSeasonForm suggested={suggested} toBuyCount={openToBuy} undeliveredCount={undelivered} />
        </section>

        {/* ---------------- rules */}
        <section className="card sec" aria-labelledby="rul-h" style={{ flex: "1 1 380px" }}>
          <div className="sechead">
            <h2 id="rul-h">Rules</h2>
          </div>
          <RulesForm cap={settings.overdue_cap} risk={settings.at_risk_days} vat={settings.vat_rate_percent} />
        </section>
      </div>

      {/* ---------------- audit log */}
      <section className="card sec" aria-labelledby="aud-h">
        <div className="sechead">
          <h2 id="aud-h">Audit log</h2>
          <form method="get" className="flex flex-wrap gap-2">
            <label htmlFor="a-who" className="sr-only-label">
              Person
            </label>
            <select id="a-who" name="who" className="inp" defaultValue={who} style={{ width: 220 }}>
              <option value="">Everyone</option>
              {members
                .filter((m) => m.full_name)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({roleLabel(m)})
                  </option>
                ))}
              <option value="system">System (signup, scheduled jobs)</option>
            </select>
            <button type="submit" className="btn">
              Filter
            </button>
            <a className="btn" href={`/admin/audit.csv${who ? `?who=${encodeURIComponent(who)}` : ""}`} download>
              Export CSV
            </a>
          </form>
        </div>
        <div className="tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Item</th>
              </tr>
            </thead>
            <tbody>
              {(audit ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>
                    {formatShortDateTime(a.created_at)}
                  </td>
                  <td>
                    {a.actor ? (
                      <>
                        {a.actor.full_name}
                        <div className="sub">{roleLabel({ role: a.actor.role, department_name: a.actor.department?.name })}</div>
                      </>
                    ) : (
                      <span className="muted">System</span>
                    )}
                  </td>
                  <td style={{ wordBreak: "break-word" }}>{describeAudit(a)}</td>
                  <td>{auditItem(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(audit ?? []).length >= limit && (
          <Link className="btn self-start" href={`/admin?limit=${limit + AUDIT_PAGE}${who ? `&who=${encodeURIComponent(who)}` : ""}#aud-h`} scroll={false}>
            Show more
          </Link>
        )}
        <p className="muted" style={{ fontSize: 13 }}>
          Every change is logged, and the log can&apos;t be edited or deleted, including by the admin.
        </p>
      </section>
    </>
  );
}
