import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import {
  formatDate,
  formatDateTime,
  formatLeadTime,
  formatPence,
  formatShortDate,
  formatShortDateTime,
  initials,
  londonDay,
  londonToday,
  roleLabel,
} from "@/lib/format";
import { orderBy, requestUrgency, URGENCY_CLASS, URGENCY_LABEL } from "@/lib/urgency";
import { displayStatus, STATUS } from "@/lib/status";
import { Notice } from "@/components/ui";
import { CommentForm, RequesterPanel, ReviewPanel, UrgentToggle } from "./panels";
import { DeliveryPanel } from "./delivery";
import { formatMoney, isCurrency, type Currency } from "@/lib/fx";

export const metadata: Metadata = { title: "Request" };

const NOTICES: Record<string, string> = {
  submitted: "Submitted. The approvers have been emailed.",
  resubmitted: "Resubmitted. The approver has been emailed.",
};

const SPONSORSHIP_LABEL: Record<string, string> = {
  none: "None",
  partial: "Discount",
  full: "Free items",
  sponsor_money: "Paid with store credit",
};

type Step = { label: string; detail: string; state: "done" | "now" | "later" | "stopped" };

export default async function RequestPage({ params, searchParams }: PageProps<"/requests/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const me = await requireMember();
  const supabase = await createClient();
  const settings = await getSettings();
  const today = londonToday();

  const { data: r } = await supabase
    .from("requests_view")
    .select("*, items:request_items(*), attachments:request_attachments(*)")
    .eq("id", id)
    .maybeSingle();
  if (!r || !r.id) notFound();

  const [{ data: activity }, { data: comments }, { data: reviews }, { data: proofs }, { data: returns }, { data: season }] =
    await Promise.all([
      supabase
        .from("request_activity")
        .select("*, actor:members(full_name, role, title, department:departments(name))")
        .eq("request_id", id)
        .order("created_at"),
      supabase
        .from("comments")
        .select("*, author:members(full_name, role, title, department:departments(name))")
        .eq("request_id", id)
        .order("created_at"),
      supabase.from("reviews").select("stage, decision, created_at").eq("request_id", id).order("created_at"),
      supabase
        .from("delivery_proofs")
        .select("*, uploader:members!delivery_proofs_uploaded_by_fkey(full_name, role, title, department:departments(name)), confirmer:members!delivery_proofs_confirmed_by_fkey(full_name, role, title, department:departments(name))")
        .eq("request_id", id)
        .order("created_at"),
      supabase
        .from("returns")
        .select("*, requester:members!returns_requested_by_fkey(full_name)")
        .eq("request_id", id)
        .order("created_at"),
      supabase.from("seasons").select("is_current").eq("id", r.season_id!).single(),
    ]);

  // Private files are opened through short-lived signed links.
  const signed = async (bucket: string, paths: string[]) => {
    if (!paths.length) return {} as Record<string, string>;
    const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 60 * 60);
    return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
  };
  const attachments = r.attachments ?? [];
  const [attachmentUrls, proofUrls, returnUrls] = await Promise.all([
    signed("attachments", attachments.map((a) => a.storage_path)),
    signed("proofs", (proofs ?? []).map((p) => p.storage_path)),
    signed("returns", (returns ?? []).map((x) => x.proof_path)),
  ]);

  const status = r.status!;
  const shown = displayStatus(status, r.expected_arrival, today);
  const isRequester = r.requester_id === me.id;
  const readOnly = !season?.is_current;
  const urgency = ["delivered", "rejected", "cancelled", "returned", "draft"].includes(status)
    ? null
    : requestUrgency(
        { status, needed_by: r.needed_by, lead_time_days: r.lead_time_days, expected_arrival: r.expected_arrival, urgent: r.urgent ?? false },
        today,
        settings.at_risk_days,
      );
  const ob = orderBy(r.needed_by, r.lead_time_days);
  const items = [...(r.items ?? [])].sort((a, b) => a.position - b.position);
  // Requests priced in another currency show the typed prices and the rate too.
  const currency: Currency = r.currency && isCurrency(r.currency) ? r.currency : "GBP";
  const foreign = currency !== "GBP";
  const requesterRole = roleLabel({ role: r.requester_role!, department_name: r.requester_department_name, title: r.requester_title });

  const splitNote =
    r.sponsorship === "sponsor_money" && (r.budget_amount_pence ?? 0) > 0
      ? `This costs ${formatPence(r.total_pence)} but ${r.supplier_name} only has ${formatPence(r.sponsor_amount_pence)} left. ${formatPence(r.sponsor_amount_pence)} will come from ${r.supplier_name} money and ${formatPence(r.budget_amount_pence)} from the ${r.department_name} budget.`
      : null;

  // Is it this person's turn to review?
  const reviewStage =
    !readOnly && !isRequester && status === "submitted" && me.is_team_principal
      ? "team_principal"
      : !readOnly && !isRequester && status === "awaiting_supervisor" && me.is_supervisor
        ? "supervisor"
        : null;

  // ---------------------------------------------------------------- progress steps
  const lastReview = (stage: string) => [...(reviews ?? [])].reverse().find((x) => x.stage === stage);
  const tpReview = lastReview("team_principal");
  const supReview = lastReview("supervisor");
  const requesterIsTp = r.requester_role === "team_principal";
  const requesterIsSup = r.requester_role === "supervisor";
  const pastTp = ["awaiting_supervisor", "approved", "ordered", "delivered", "return_requested", "returned"].includes(status);
  const pastSup = ["approved", "ordered", "delivered", "return_requested", "returned"].includes(status);
  const ordered = ["ordered", "delivered", "return_requested", "returned"].includes(status);

  const reviewStep = (label: string, stage: "team_principal" | "supervisor", passed: boolean, skipped: boolean, review: typeof tpReview): Step => {
    if (skipped) return { label, detail: "Not needed", state: "done" };
    if (passed) return { label, detail: `Approved${review ? ` · ${formatShortDate(londonDay(review.created_at))}` : ""}`, state: "done" };
    if (status === "rejected" && review?.decision === "reject") return { label, detail: "Rejected", state: "stopped" };
    if (status === "changes_requested" && r.changes_requested_stage === stage) return { label, detail: "Changes requested", state: "now" };
    const waiting = (stage === "team_principal" && status === "submitted") || (stage === "supervisor" && status === "awaiting_supervisor");
    if (waiting) {
      const mine = reviewStage === stage;
      return { label, detail: mine ? "Waiting for your review" : "Waiting for review", state: "now" };
    }
    return { label, detail: stage === "team_principal" ? "Team Principal" : "Supervisor", state: "later" };
  };

  const steps: Step[] = [
    {
      label: "Submitted",
      detail: r.submitted_at ? `${r.requester_name} · ${formatShortDate(londonDay(r.submitted_at))}` : "Draft",
      state: r.submitted_at ? "done" : "now",
    },
    reviewStep("Team Principal Approval", "team_principal", pastTp, requesterIsTp || requesterIsSup, tpReview),
    reviewStep("Supervisor Approval", "supervisor", pastSup, requesterIsSup, supReview),
    {
      label: "Ordered",
      detail: ordered ? `${r.ordered_at ? formatShortDate(londonDay(r.ordered_at)) : "Ordered"}` : "Supervisor places order",
      state: ordered ? "done" : status === "approved" ? "now" : "later",
    },
    {
      label: "Delivered",
      detail: status === "delivered" || status === "returned" || (status === "return_requested" && r.status_before_return === "delivered") ? "Proof confirmed" : "Photo + confirmation",
      state: ["delivered", "returned"].includes(status) ? "done" : status === "ordered" ? "now" : "later",
    },
  ];

  // ---------------------------------------------------------------- timeline (activity + comments)
  type Entry = { at: string; who: { full_name: string | null; role: "team_principal" | "supervisor" | "head"; title: string | null; department: { name: string } | null } | null; text: string; comment?: string | null; pill?: string | null; isComment?: boolean };
  const timeline: Entry[] = [
    ...(activity ?? []).map((a) => ({ at: a.created_at, who: a.actor, text: a.message, comment: a.comment, pill: a.pill })),
    ...(comments ?? []).map((c) => ({ at: c.created_at, who: c.author, text: "commented", comment: c.body, isComment: true })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const meta = [
    r.department_name,
    r.supplier_name,
    r.ships_from ? `Ships from ${r.ships_from}` : null,
    `Requested by ${r.requester_name} (${requesterRole})`,
    r.submitted_at ? `Submitted ${formatDate(londonDay(r.submitted_at))}` : "Not submitted yet",
  ].filter(Boolean);

  return (
    <>
      <Link href={["delivered", "rejected", "cancelled", "returned"].includes(status) ? "/past" : "/"} style={{ fontSize: 15 }}>
        ← {["delivered", "rejected", "cancelled", "returned"].includes(status) ? "Past requests" : "Active requests"}
      </Link>
      <Notice text={typeof query.notice === "string" ? NOTICES[query.notice] : null} />

      <header className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="muted" style={{ fontWeight: 600 }}>
            {r.ref ?? "Draft"}
          </span>
          <span className={STATUS[shown].pill}>{STATUS[shown].label}</span>
          {urgency && <span className={URGENCY_CLASS[urgency]}>{URGENCY_LABEL[urgency]}</span>}
          {r.urgent && urgency !== "urgent" && <span className="u u-urgent">Urgent</span>}
          {r.sponsorship !== "none" && <span className="tag">{SPONSORSHIP_LABEL[r.sponsorship!]}</span>}
        </div>
        <h1 className="page-title">{r.title || "Untitled draft"}</h1>
        <p className="muted">{meta.join(" · ")}</p>
      </header>

      {status !== "draft" && status !== "cancelled" && (
        <ol aria-label="Progress" className="flex flex-wrap gap-2.5" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {steps.map((s, i) => (
            <li key={s.label} className={`step ${s.state}`}>
              <span className="dot" aria-hidden="true">
                {s.state === "done" ? "✓" : s.state === "stopped" ? "✕" : i + 1}
              </span>
              <span style={{ fontWeight: 600 }}>{s.label}</span>
              <span style={{ fontSize: 13 }} className={s.state === "now" ? undefined : "muted"}>
                {s.detail}
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-col gap-4" style={{ flex: "999 1 560px" }}>
          <section className="card" aria-labelledby="items-h" style={{ overflow: "hidden" }}>
            <div style={{ padding: "20px 20px 8px" }}>
              <h2 id="items-h" style={{ fontWeight: 600, fontSize: 17 }}>
                Items
              </h2>
            </div>
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Part no.</th>
                    <th>Manufacturer</th>
                    <th>From</th>
                    <th className="num">Qty</th>
                    <th className="num">Unit ({r.no_vat ? "no" : r.prices_include_vat ? "inc" : "ex"} VAT)</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td style={{ fontWeight: 600 }}>
                        {it.name || "Unnamed item"}
                        {it.link && (
                          <div>
                            <a href={it.link} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 400, fontSize: 13 }}>
                              Product link
                            </a>
                          </div>
                        )}
                      </td>
                      <td>{it.part_number || <span className="muted">—</span>}</td>
                      <td>{it.manufacturer || <span className="muted">—</span>}</td>
                      <td>{it.shipped_from || <span className="muted">—</span>}</td>
                      <td className="num">{it.quantity}</td>
                      <td className="num">
                        {it.unit_price_pence == null ? "—" : formatPence(it.unit_price_pence)}
                        {foreign && it.unit_price_original != null && <div className="sub">{formatMoney(Number(it.unit_price_original), currency)}</div>}
                      </td>
                      <td className="num">{formatPence(it.quantity * (it.unit_price_pence ?? 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col items-end gap-1.5" style={{ padding: "16px 20px" }}>
              <span className="muted">
                {r.no_vat ? "No VAT" : `VAT (${Number(r.vat_rate_percent)}%) ${formatPence(r.vat_pence)}${r.prices_include_vat ? " included" : ""}`} ·{" "}
                {r.shipping_included ? "Shipping and duty included" : `Shipping and duty ${formatPence(r.shipping_pence)}`}
              </span>
              {foreign && (
                <span className="muted" style={{ fontSize: 14 }}>
                  Priced in {currency} · 1 {currency} = £{Number(r.exchange_rate).toFixed(4)}
                  {r.rate_date ? ` (rate from ${formatShortDate(r.rate_date)})` : ""}
                </span>
              )}
              <span style={{ fontWeight: 700, fontSize: 17 }}>Total {formatPence(r.total_pence)}</span>
              {r.sponsorship === "sponsor_money" && (
                <span className="muted" style={{ fontSize: 14 }}>
                  {formatPence(r.sponsor_amount_pence)} from {r.supplier_name} money · {formatPence(r.budget_amount_pence)} from the{" "}
                  {r.department_name} budget
                </span>
              )}
              {r.sponsorship === "partial" && r.sponsor_full_value_pence != null && (
                <span className="muted" style={{ fontSize: 14 }}>
                  Full value {formatPence(r.sponsor_full_value_pence)} · the team pays {formatPence(r.total_pence)}
                </span>
              )}
              {r.refund_pence != null && <span className="muted">Refund {formatPence(r.refund_pence)}</span>}
              {splitNote && (
                <p className="note note-warn" role="note" style={{ alignSelf: "stretch" }}>
                  {splitNote}
                </p>
              )}
            </div>
          </section>

          <section className="card sec" aria-labelledby="info-h">
            <h2 id="info-h">Details</h2>
            <div className="dl">
              <div>
                <span className="kicker">Needed by</span>
                <span>{r.needed_by ? formatDate(r.needed_by) : <span className="muted">Not set</span>}</span>
              </div>
              <div>
                <span className="kicker">Lead time</span>
                <span>{r.lead_time_days != null ? formatLeadTime(r.lead_time_days) : <span className="muted">Not set</span>}</span>
              </div>
              <div>
                <span className="kicker">Order by</span>
                <span style={{ fontWeight: 600 }}>{ob ? formatDate(ob) : <span className="muted">—</span>}</span>
              </div>
              <div>
                <span className="kicker">Expected arrival</span>
                <span>{r.expected_arrival ? formatDate(r.expected_arrival) : <span className="muted">Not set yet</span>}</span>
              </div>
              <div>
                <span className="kicker">Sponsorship</span>
                <span>{SPONSORSHIP_LABEL[r.sponsorship!]}</span>
              </div>
              {r.order_reference && (
                <div>
                  <span className="kicker">Order reference</span>
                  <span>{r.order_reference}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span className="kicker">What it&apos;s for</span>
              <span style={{ whiteSpace: "pre-wrap" }}>{r.purpose || <span className="muted">Not filled in</span>}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="kicker">Extra notes</span>
              <span style={{ whiteSpace: "pre-wrap" }}>{r.notes || <span className="muted">None</span>}</span>
            </div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((a) => (
                  <a key={a.id} className="file" href={attachmentUrls[a.storage_path] ?? undefined} target="_blank" rel="noopener noreferrer">
                    {a.file_name}
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="card sec" aria-labelledby="tl-h">
            <h2 id="tl-h">Activity</h2>
            <div>
              {timeline.length === 0 && <p className="muted">Nothing yet.</p>}
              {timeline.map((e, i) => {
                const pill = e.pill ? STATUS[e.pill as keyof typeof STATUS] : null;
                return (
                  <div key={i} className="ev">
                    <span className="av" aria-hidden="true">
                      {initials(e.who?.full_name)}
                    </span>
                    <div className="flex-1">
                      <strong>{e.who?.full_name ?? "System"}</strong>{" "}
                      {e.who && <span className="muted">({roleLabel({ role: e.who.role, department_name: e.who.department?.name, title: e.who.title })})</span>} {e.text}
                      {pill && !e.isComment && (
                        <span className={pill.pill} style={{ marginLeft: 6 }}>
                          {pill.label}
                        </span>
                      )}{" "}
                      <span className="muted" title={formatDateTime(e.at)}>
                        · {formatShortDateTime(e.at)}
                      </span>
                      {e.comment && <div className="quote">{e.comment}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            {!readOnly && <CommentForm requestId={id} />}
          </section>
        </div>

        <aside className="flex flex-col gap-4" style={{ flex: "1 1 300px" }}>
          {reviewStage && <ReviewPanel requestId={id} stage={reviewStage} splitNote={splitNote} />}
          {isRequester && !readOnly && !["rejected", "cancelled", "returned", "delivered"].includes(status) && (
            <RequesterPanel
              requestId={id}
              canEdit={status === "draft" || status === "changes_requested"}
              canCancel={["submitted", "awaiting_supervisor", "changes_requested", "approved"].includes(status)}
              ordered={ordered}
            />
          )}
          {me.is_team_principal && !readOnly && !["draft", "delivered", "rejected", "cancelled", "returned"].includes(status) && (
            <UrgentToggle requestId={id} urgent={r.urgent ?? false} />
          )}
          <DeliveryPanel
            request={{ id, status, expected_arrival: r.expected_arrival, requester_id: r.requester_id!, total_pence: r.total_pence ?? 0 }}
            me={{ id: me.id, isSupervisor: me.is_supervisor, isTeamPrincipal: me.is_team_principal }}
            requesterIsTp={requesterIsTp}
            readOnly={readOnly}
            proofs={(proofs ?? []).map((p) => ({
              id: p.id,
              file_name: p.file_name,
              url: proofUrls[p.storage_path] ?? null,
              uploaded_by: p.uploaded_by,
              uploader: p.uploader?.full_name ?? "",
              uploaded_at: p.created_at,
              confirmed_by: p.confirmer?.full_name ?? null,
              confirmed_at: p.confirmed_at,
            }))}
            returns={(returns ?? []).map((x) => ({
              id: x.id,
              reason: x.reason,
              file_name: x.proof_file_name,
              url: returnUrls[x.proof_path] ?? null,
              requested_by: x.requester?.full_name ?? "",
              decision: x.decision,
              refund_pence: x.refund_pence,
              created_at: x.created_at,
            }))}
          />
        </aside>
      </div>
    </>
  );
}
