import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSelectedSeason } from "@/lib/season";
import { getDepartments } from "@/lib/settings";
import { formatDate, formatPence, formatShortDate, formatShortDateTime, penceToInput, roleLabel } from "@/lib/format";
import { claimPill, claimStatusLabel } from "@/lib/claims";
import { Notice, PageHeader } from "@/components/ui";
import { ClaimForm } from "./ClaimForm";
import { ClaimPay, ClaimReceipt, ClaimReview } from "./ClaimPanels";
import type { ClaimInput } from "./actions";

export const metadata: Metadata = { title: "Reimbursements" };

const NOTICES: Record<string, string> = {
  submitted: "Claim submitted. The approver has been emailed.",
  deleted: "Draft claim deleted.",
};

const DECISION: Record<string, string> = { approve: "approved", changes: "requested changes", reject: "rejected" };

export default async function ReimbursementsPage({ searchParams }: PageProps<"/reimbursements">) {
  const me = await requireMember();
  const params = await searchParams;
  const str = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const [season, departments] = await Promise.all([getSelectedSeason(), getDepartments()]);
  const supabase = await createClient();

  const { data: claims } = await supabase
    .from("reimbursement_claims")
    .select("*, claimant:members!reimbursement_claims_claimant_id_fkey(full_name, role, title, department:departments(name)), department:departments(name)")
    .eq("season_id", season.id)
    .order("created_at", { ascending: false });

  // Drafts are private working copies: only the claimant sees theirs in the list.
  const visible = (claims ?? []).filter((c) => c.status !== "draft" || c.claimant_id === me.id);
  const selected = visible.find((c) => c.id === str("claim")) ?? null;
  const editing = visible.find((c) => c.id === str("edit") && c.claimant_id === me.id && ["draft", "changes_requested"].includes(c.status)) ?? null;

  // Bank details (private): RLS only returns them to the claimant and the Supervisor.
  const bankFor = async (claimId: string | undefined) =>
    claimId ? (await supabase.from("claim_bank_details").select("*").eq("claim_id", claimId).maybeSingle()).data : null;
  const [editBank, selectedBank] = await Promise.all([bankFor(editing?.id), bankFor(selected?.id)]);

  const [{ data: reviews }, receiptUrl] = await Promise.all([
    selected
      ? supabase
          .from("reviews")
          .select("*, reviewer:members(full_name, role, title, department:departments(name))")
          .eq("claim_id", selected.id)
          .order("created_at")
      : Promise.resolve({ data: [] as never[] }),
    selected?.receipt_path
      ? supabase.storage
          .from("receipts")
          .createSignedUrl(selected.receipt_path, 3600)
          .then((r) => r.data?.signedUrl ?? null)
      : Promise.resolve(null),
  ]);

  const formInitial = (c: typeof editing): ClaimInput =>
    c
      ? {
          id: c.id,
          already_bought: c.already_bought,
          item: c.item,
          department_id: c.department_id ?? "",
          where_bought: c.where_bought,
          price: penceToInput(c.price_pence),
          price_includes_vat: c.price_includes_vat,
          bought_on: c.bought_on ?? "",
          reason: c.reason,
          notes: c.notes,
          receipt_path: c.receipt_path,
          receipt_name: c.receipt_name,
          account_name: editBank?.account_name ?? "",
          bank_name: editBank?.bank_name ?? "",
          sort_code: editBank?.sort_code ?? "",
          account_number: editBank?.account_number ?? "",
        }
      : {
          id: null,
          already_bought: true,
          item: "",
          department_id: me.department_id ?? "",
          where_bought: "",
          price: "",
          price_includes_vat: true,
          bought_on: "",
          reason: "",
          notes: "",
          receipt_path: null,
          receipt_name: null,
          account_name: "",
          bank_name: "",
          sort_code: "",
          account_number: "",
        };

  // Whose turn is it on the selected claim?
  const sel = selected;
  const claimantIsMe = sel?.claimant_id === me.id;
  const reviewStage =
    sel && !claimantIsMe && !season.readOnly
      ? sel.status === "submitted" && me.is_team_principal
        ? "Team Principal Approval"
        : sel.status === "awaiting_supervisor" && me.is_supervisor
          ? "Supervisor Approval"
          : null
      : null;

  return (
    <>
      <PageHeader
        title="Reimbursement claims"
        subtitle="For things you paid for yourself, approved by the Team Principal and then the Supervisor."
      />
      <Notice text={NOTICES[str("notice")]} />

      {sel && (
        <section className="card sec" aria-labelledby="sel-h" style={{ border: "2px solid var(--primary)" }}>
          <div className="sechead">
            <h2 id="sel-h">
              {sel.ref ?? "Draft"} · {sel.item || "Untitled claim"}
            </h2>
            <span className={claimPill(sel.status)}>{claimStatusLabel(sel.status, !!sel.receipt_path, sel.paid_on)}</span>
          </div>
          <div className="dl">
            <div>
              <span className="kicker">Claimed by</span>
              <span>
                {sel.claimant?.full_name}
                <span className="sub"> {sel.claimant ? roleLabel({ role: sel.claimant.role, department_name: sel.claimant.department?.name, title: sel.claimant.title }) : ""}</span>
              </span>
            </div>
            <div>
              <span className="kicker">Amount</span>
              <span>
                {formatPence(sel.price_pence)} {sel.price_includes_vat ? "inc VAT" : "ex VAT"}
              </span>
            </div>
            <div>
              <span className="kicker">Department</span>
              <span>{sel.department?.name}</span>
            </div>
            <div>
              <span className="kicker">Where from</span>
              <span>{sel.where_bought}</span>
            </div>
            <div>
              <span className="kicker">{sel.already_bought ? "Bought" : "Planned for"}</span>
              <span>{formatDate(sel.bought_on)}</span>
            </div>
            <div>
              <span className="kicker">Proof of payment</span>
              <span>
                {receiptUrl ? (
                  <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
                    {sel.receipt_name}
                  </a>
                ) : (
                  <span className="muted">Not added yet</span>
                )}
              </span>
            </div>
            {/* Private: only returned to the claimant and the Supervisor. */}
            {selectedBank && (
              <div>
                <span className="kicker">Pay back to</span>
                <span>
                  {selectedBank.account_name} · {selectedBank.bank_name}
                  <br />
                  Sort code {selectedBank.sort_code.replace(/(\d{2})(\d{2})(\d{2})/, "$1-$2-$3")} · Account {selectedBank.account_number}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <span className="kicker">Why it was needed</span>
            <span style={{ whiteSpace: "pre-wrap" }}>{sel.reason}</span>
          </div>
          {sel.notes && (
            <div className="flex flex-col gap-1">
              <span className="kicker">Notes</span>
              <span style={{ whiteSpace: "pre-wrap" }}>{sel.notes}</span>
            </div>
          )}
          {(reviews ?? []).length > 0 && (
            <div>
              {(reviews ?? []).map((r) => (
                <div key={r.id} className="ev">
                  <div>
                    <strong>{r.reviewer?.full_name}</strong>{" "}
                    <span className="muted">({r.reviewer ? roleLabel({ role: r.reviewer.role, department_name: r.reviewer.department?.name, title: r.reviewer.title }) : ""})</span>{" "}
                    {DECISION[r.decision]} <span className="muted">· {formatShortDateTime(r.created_at)}</span>
                    {r.comment && <div className="quote">{r.comment}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {reviewStage && <ClaimReview claimId={sel.id} stageLabel={reviewStage} />}
          {!season.readOnly && me.is_supervisor && sel.status === "approved" && sel.receipt_path && <ClaimPay claimId={sel.id} />}
          {!season.readOnly && me.is_supervisor && sel.status === "approved" && !sel.receipt_path && (
            <p className="muted">Approved to buy. It can be paid once the claimant adds proof of payment.</p>
          )}
          {!season.readOnly && claimantIsMe && !sel.receipt_path && !["paid", "rejected", "draft", "changes_requested"].includes(sel.status) && (
            <ClaimReceipt claimId={sel.id} plannedDate={sel.bought_on} />
          )}
          {!season.readOnly && claimantIsMe && ["draft", "changes_requested"].includes(sel.status) && (
            <Link className="btn self-start" href={`/reimbursements?edit=${sel.id}`}>
              Edit claim
            </Link>
          )}
          <Link href="/reimbursements" style={{ fontSize: 15 }}>
            Close
          </Link>
        </section>
      )}

      {!season.readOnly && (
        <ClaimForm key={editing?.id ?? "new"} departments={departments} initial={formInitial(editing)} status={editing?.status ?? "draft"} />
      )}

      <section aria-labelledby="mine-h" className="flex flex-col gap-3">
        <h2 id="mine-h" className="section-title">
          Claims
        </h2>
        <div className="card tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Claim</th>
                <th>Claimed by</th>
                <th className="num">Amount</th>
                <th>Bought</th>
                <th>Proof of payment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    No claims yet.
                  </td>
                </tr>
              )}
              {visible.map((c) => (
                <tr key={c.id} className={c.id === sel?.id ? "sel" : undefined}>
                  <td>
                    <Link className="rowlink" href={`/reimbursements?claim=${c.id}`}>
                      {c.item || "Untitled claim"}
                    </Link>
                    <div className="sub">
                      {c.ref ?? "Draft"} · {c.department?.name ?? "No department"}
                    </div>
                  </td>
                  <td>
                    {c.claimant?.full_name}
                    <div className="sub">{c.claimant ? roleLabel({ role: c.claimant.role, department_name: c.claimant.department?.name, title: c.claimant.title }) : ""}</div>
                  </td>
                  <td className="num">{formatPence(c.price_pence)}</td>
                  <td>{c.already_bought && c.bought_on ? formatShortDate(c.bought_on) : "Not yet"}</td>
                  <td>{c.receipt_path ? "Attached" : <span className="muted">{c.already_bought ? "Missing" : "Due after buying"}</span>}</td>
                  <td>
                    <span className={claimPill(c.status)}>{claimStatusLabel(c.status, !!c.receipt_path, c.paid_on)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 14 }}>
          The supervisor marks a claim as paid.
        </p>
      </section>
    </>
  );
}
