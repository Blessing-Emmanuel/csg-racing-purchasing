import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEach } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import { formatDate, formatPence } from "@/lib/format";

/**
 * Who gets which email (spec §13). Called by Server Actions after a
 * transition function has succeeded. Emails are short: what happened, the
 * title and reference, and a link.
 *
 * People are emailed at their uni email, or their backup email once their
 * sign-in has been switched to it.
 *
 * Lookups here use the admin client, because the scheduled overdue reminder
 * runs without a signed-in user. Every caller has already done the
 * permission-checked change before asking for an email.
 */

type Person = { id: string; email: string; full_name: string | null; role: string; is_finance: boolean };

async function people(): Promise<Person[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("members")
    .select("id, uni_email, backup_email, use_backup_email, full_name, role, is_finance, active, auth_user_id")
    .eq("active", true)
    .not("auth_user_id", "is", null);
  return (data ?? []).map((m) => ({
    id: m.id,
    email: m.use_backup_email && m.backup_email ? m.backup_email : m.uni_email,
    full_name: m.full_name,
    role: m.role,
    is_finance: m.is_finance,
  }));
}

const teamPrincipal = (all: Person[]) => all.filter((p) => p.role === "team_principal");
const supervisor = (all: Person[]) => all.filter((p) => p.role === "supervisor");
const byId = (all: Person[], id: string | null | undefined) => all.filter((p) => p.id === id);
const emails = (...groups: Person[][]) => groups.flat().map((p) => p.email);

/** The request details every email needs, plus the sponsor-split warning if there is one. */
async function requestInfo(id: string) {
  const supabase = createAdminClient();
  const { data: r } = await supabase
    .from("requests")
    .select("id, ref, title, requester_id, total_pence, sponsor_amount_pence, budget_amount_pence, sponsorship, expected_arrival, supplier:suppliers(name), department:departments(name)")
    .eq("id", id)
    .single();
  if (!r) return null;
  const name = `${r.ref ?? "Draft"} · ${r.title}`;
  const split =
    r.sponsorship === "sponsor_money" && r.budget_amount_pence > 0
      ? `This costs ${formatPence(r.total_pence)} but ${r.supplier?.name} only has ${formatPence(r.sponsor_amount_pence)} left. ${formatPence(r.sponsor_amount_pence)} will come from ${r.supplier?.name} money and ${formatPence(r.budget_amount_pence)} from the ${r.department?.name} budget.`
      : null;
  return { ...r, name, split, link: { label: "Open the request", url: `${siteUrl()}/requests/${r.id}` } };
}

/** After submit or resubmit. `status` is the status it moved to. */
export async function notifySubmitted(requestId: string, status: string, resubmitted: boolean) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  const lines = (first: string) => [first, `${r.name} · ${formatPence(r.total_pence)}`, ...(r.split ? [r.split] : [])];

  if (status === "approved") {
    // The supervisor's own request: no approval needed, the TP is told.
    await sendEach(emails(teamPrincipal(all)), {
      subject: `For information: ${r.name}`,
      lines: lines("The supervisor raised a request. It needs no approval because the supervisor pays with the team card."),
      link: r.link,
    });
  } else if (status === "submitted") {
    await sendEach(emails(teamPrincipal(all)), {
      subject: `${resubmitted ? "Resubmitted" : "Waiting for Team Principal Approval"}: ${r.name}`,
      lines: lines(resubmitted ? "A request was resubmitted and needs Team Principal Approval." : "A new request needs Team Principal Approval."),
      link: r.link,
    });
  } else if (status === "awaiting_supervisor") {
    await sendEach(emails(supervisor(all)), {
      subject: `${resubmitted ? "Resubmitted" : "Waiting for Supervisor Approval"}: ${r.name}`,
      lines: lines(resubmitted ? "A request was resubmitted and needs Supervisor Approval." : "A request needs Supervisor Approval."),
      link: r.link,
    });
  }
}

export async function notifyReviewed(requestId: string, decision: "approve" | "changes" | "reject", stage: "team_principal" | "supervisor", comment: string) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  const requester = byId(all, r.requester_id);
  const withComment = (first: string) => [first, r.name, ...(comment.trim() ? [`Comment: ${comment.trim()}`] : []), ...(r.split ? [r.split] : [])];

  if (decision === "approve" && stage === "team_principal") {
    await sendEach(emails(supervisor(all)), {
      subject: `Waiting for Supervisor Approval: ${r.name}`,
      lines: withComment(`Team Principal Approval was given. It now needs Supervisor Approval (${formatPence(r.total_pence)}).`),
      link: r.link,
    });
    await sendEach(emails(requester), { subject: `Team Principal Approval given: ${r.name}`, lines: withComment("Your request has Team Principal Approval and has gone to the supervisor."), link: r.link });
  } else if (decision === "approve") {
    await sendEach(emails(requester), { subject: `Approved: ${r.name}`, lines: withComment("Your request has both approvals. The supervisor will order it."), link: r.link });
  } else {
    const what = decision === "changes" ? "Changes requested" : "Rejected";
    const first = decision === "changes" ? "Changes were requested on your request. Edit it and resubmit." : "Your request was rejected.";
    await sendEach(emails(requester), { subject: `${what}: ${r.name}`, lines: withComment(first), link: r.link });
    if (stage === "supervisor") {
      await sendEach(emails(teamPrincipal(all)), {
        subject: `${what} by the supervisor: ${r.name}`,
        lines: withComment(decision === "changes" ? "The supervisor asked for changes." : "The supervisor rejected this request."),
        link: r.link,
      });
    }
  }
}

export async function notifyOrdered(requestId: string) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  await sendEach(emails(byId(all, r.requester_id)), {
    subject: `Ordered: ${r.name}`,
    lines: [`Your request has been ordered. Expected arrival: ${formatDate(r.expected_arrival)}.`, r.name, "When it arrives, upload a photo of it as proof of delivery."],
    link: r.link,
  });
}

/** A proof photo needs confirming by someone other than the uploader: tell the other heads. */
export async function notifyProofUploaded(requestId: string, uploaderId: string) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  await sendEach(emails(all.filter((p) => p.id !== uploaderId)), {
    subject: `Proof of delivery to confirm: ${r.name}`,
    lines: ["A photo of a delivery was uploaded. Anyone except the uploader can confirm it.", r.name],
    link: r.link,
  });
}

export async function notifyOverdue(requestId: string) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  await sendEach(emails(byId(all, r.requester_id)), {
    subject: `Overdue for proof: ${r.name}`,
    lines: [
      `This was expected on ${formatDate(r.expected_arrival)} and has no confirmed proof of delivery yet.`,
      r.name,
      "Upload a photo when it arrives, or update the expected arrival date. Too many overdue proofs stop you submitting new requests.",
    ],
    link: r.link,
  });
}

export async function notifyReturnRequested(requestId: string) {
  const [all, r] = await Promise.all([people(), requestInfo(requestId)]);
  if (!r) return;
  // The Team Principal decides returns, unless it's their own request.
  const decider = all.find((p) => p.id === r.requester_id)?.role === "team_principal" ? supervisor(all) : teamPrincipal(all);
  await sendEach(emails(decider), { subject: `Return requested: ${r.name}`, lines: ["A return was requested and needs a decision.", r.name], link: r.link });
}

// ------------------------------------------------------------------ claims

async function claimInfo(id: string) {
  const supabase = createAdminClient();
  const { data: c } = await supabase.from("reimbursement_claims").select("id, ref, item, claimant_id, price_pence").eq("id", id).single();
  if (!c) return null;
  return { ...c, name: `${c.ref ?? "Claim"} · ${c.item}`, link: { label: "Open reimbursements", url: `${siteUrl()}/reimbursements` } };
}

/** Claim submitted / approved / paid: the next approver and the claimant (spec §13). */
export async function notifyClaim(claimId: string, status: string) {
  const [all, c] = await Promise.all([people(), claimInfo(claimId)]);
  if (!c) return;
  const claimant = byId(all, c.claimant_id);
  const amount = formatPence(c.price_pence);
  if (status === "submitted") {
    await sendEach(emails(teamPrincipal(all)), { subject: `Claim waiting for Team Principal Approval: ${c.name}`, lines: [`A reimbursement claim for ${amount} needs approval.`, c.name], link: c.link });
    await sendEach(emails(claimant), { subject: `Claim submitted: ${c.name}`, lines: ["Your claim has been submitted for Team Principal Approval.", c.name], link: c.link });
  } else if (status === "awaiting_supervisor") {
    await sendEach(emails(supervisor(all)), { subject: `Claim waiting for Supervisor Approval: ${c.name}`, lines: [`A reimbursement claim for ${amount} needs Supervisor Approval.`, c.name], link: c.link });
    await sendEach(emails(claimant), { subject: `Claim update: ${c.name}`, lines: ["Your claim has Team Principal Approval and has gone to the supervisor.", c.name], link: c.link });
  } else if (status === "approved") {
    await sendEach(emails(claimant, supervisor(all)), { subject: `Claim approved: ${c.name}`, lines: ["The claim has both approvals. The supervisor pays it once there's a receipt.", c.name], link: c.link });
  } else if (status === "paid") {
    await sendEach(emails(claimant), { subject: `Claim paid: ${c.name}`, lines: [`Your claim for ${amount} has been marked as paid.`, c.name], link: c.link });
  } else if (status === "changes_requested" || status === "rejected") {
    await sendEach(emails(claimant), {
      subject: `${status === "rejected" ? "Claim rejected" : "Changes requested on your claim"}: ${c.name}`,
      lines: [status === "rejected" ? "Your claim was rejected." : "Changes were requested on your claim. Edit it and resubmit.", c.name],
      link: c.link,
    });
  }
}

// ------------------------------------------------------------------ sponsorship

export async function notifySponsorshipLogged(what: string) {
  const all = await people();
  await sendEach(emails(all.filter((p) => p.is_finance)), {
    subject: `Sponsorship logged: ${what}`,
    lines: ["A sponsorship was logged and is waiting for you to acknowledge it.", what],
    link: { label: "Open Sponsorship", url: `${siteUrl()}/sponsorship` },
  });
}
