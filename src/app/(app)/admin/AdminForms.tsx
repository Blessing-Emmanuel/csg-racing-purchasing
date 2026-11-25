"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { inviteMember, resendInvite, setMemberActive, switchToBackupEmail, transferAdmin, updateMember } from "./member-actions";
import { addDepartment, addSupplier, saveBudgets, saveRules, startNewSeason, updateSupplier } from "./actions";
import { logSponsorMoney } from "../sponsorship/actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import type { FormState } from "@/lib/form";

type Dept = { id: string; name: string };
type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** A <dialog> opened by a button, holding one form. */
function DialogForm({
  buttonLabel,
  buttonClass = "btn btn-small",
  title,
  action,
  children,
  submitLabel = "Save",
  danger,
}: {
  buttonLabel: string;
  buttonClass?: string;
  title: string;
  action: Action;
  children: React.ReactNode;
  submitLabel?: string;
  danger?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={buttonClass} onClick={() => dialog.current?.showModal()}>
        {buttonLabel}
      </button>
      <dialog ref={dialog} className="modal" aria-label={title}>
        <form action={formAction} className="flex flex-col gap-4">
          <h2 className="section-title">{title}</h2>
          <FormMessage state={state} />
          {children}
          <div className="flex flex-wrap gap-2">
            <SubmitButton className={danger ? "btn btn-danger" : "btn btn-primary"}>{submitLabel}</SubmitButton>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function RoleFields({ departments, role, departmentId, isFinance, title }: { departments: Dept[]; role?: string; departmentId?: string | null; isFinance?: boolean; title?: string | null }) {
  // Every member row has its own dialog, so ids must be unique per instance.
  const id = useId();
  return (
    <>
      <div>
        <label className="lbl" htmlFor={`${id}-role`}>
          Role
        </label>
        <select id={`${id}-role`} name="role" className="inp" defaultValue={role ?? "head"}>
          <option value="head">Department head</option>
          <option value="team_principal">Team Principal</option>
          <option value="supervisor">Supervisor</option>
        </select>
      </div>
      <div>
        <label className="lbl" htmlFor={`${id}-dept`}>
          Department <span className="opt">(for heads)</span>
        </label>
        <select id={`${id}-dept`} name="department_id" className="inp" defaultValue={departmentId ?? ""}>
          <option value="">None</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="lbl" htmlFor={`${id}-title`}>
          Job title <span className="opt">(optional, e.g. Chassis Lead)</span>
        </label>
        <input id={`${id}-title`} name="title" className="inp" defaultValue={title ?? ""} maxLength={40} />
      </div>
      <label className="flex items-center gap-2.5" style={{ minHeight: 44 }}>
        <input type="checkbox" name="is_finance" className="chk" defaultChecked={isFinance} />
        Finance flag (gets sponsorship notifications and acknowledges them)
      </label>
    </>
  );
}

export function InviteButton({ departments }: { departments: Dept[] }) {
  return (
    <DialogForm buttonLabel="Invite member" buttonClass="btn btn-primary" title="Invite a member" action={inviteMember} submitLabel="Invite">
      <div>
        <label className="lbl" htmlFor="m-email">
          Uni email
        </label>
        <input id="m-email" name="uni_email" type="email" className="inp" required />
        <p className="hint">They get a link that works once and expires after 7 days.</p>
      </div>
      <RoleFields departments={departments} />
    </DialogForm>
  );
}

export type MemberForAdmin = {
  id: string;
  full_name: string | null;
  role: string;
  department_id: string | null;
  is_finance: boolean;
  is_admin: boolean;
  title: string | null;
  active: boolean;
  signedUp: boolean;
  backupConfirmed: boolean;
};

/** Edit, make inactive / reactivate, resend invite, switch sign-in email. */
export function MemberActions({ member, departments, isMe }: { member: MemberForAdmin; departments: Dept[]; isMe: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <DialogForm buttonLabel="Edit" title={`Edit ${member.full_name ?? "member"}`} action={updateMember}>
        <input type="hidden" name="member_id" value={member.id} />
        <RoleFields departments={departments} role={member.role} departmentId={member.department_id} isFinance={member.is_finance} title={member.title} />
      </DialogForm>
      {!member.signedUp && (
        <DialogForm buttonLabel="Resend invite" title="Send a new invite?" action={resendInvite} submitLabel="Send new invite">
          <input type="hidden" name="member_id" value={member.id} />
          <p>The old link stops working.</p>
        </DialogForm>
      )}
      {member.signedUp && member.backupConfirmed && (
        <DialogForm buttonLabel="Use backup email" title="Switch sign-in to the backup email?" action={switchToBackupEmail} submitLabel="Switch">
          <input type="hidden" name="member_id" value={member.id} />
          <p>Use this when their uni email has been closed. They can still sign in with either address, and emails will go to the backup.</p>
        </DialogForm>
      )}
      {!isMe && (
        <DialogForm
          buttonLabel={member.active ? "Make inactive" : "Reactivate"}
          title={member.active ? "Make this member inactive?" : "Reactivate this member?"}
          action={setMemberActive}
          submitLabel={member.active ? "Make inactive" : "Reactivate"}
          danger={member.active}
        >
          <input type="hidden" name="member_id" value={member.id} />
          <input type="hidden" name="active" value={member.active ? "false" : "true"} />
          <p>
            {member.active
              ? "They won't be able to sign in. Everything they submitted stays."
              : "They'll be able to sign in again with their existing password."}
          </p>
        </DialogForm>
      )}
    </div>
  );
}

export function TransferAdminButton({ candidates }: { candidates: { id: string; label: string }[] }) {
  return (
    <DialogForm buttonLabel="Transfer admin" buttonClass="btn" title="Transfer admin" action={transferAdmin} submitLabel="Transfer" danger>
      <p>You stop being the admin and won&apos;t see this page any more.</p>
      <div>
        <label className="lbl" htmlFor="ta-m">
          New admin
        </label>
        <select id="ta-m" name="member_id" className="inp" required>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    </DialogForm>
  );
}

/** "Set budgets" on the dashboard: the budgets form in a dialog. */
export function SetBudgetsButton({ rows }: { rows: { id: string; name: string; budget: string }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="btn btn-small" onClick={() => dialog.current?.showModal()}>
        Set budgets
      </button>
      <dialog ref={dialog} className="modal" aria-labelledby="sb-h">
        <div className="flex flex-col gap-4">
          <h2 id="sb-h" className="section-title">
            Department budgets
          </h2>
          <BudgetsForm rows={rows.map((r) => ({ ...r, head: "" }))} showHead={false} />
          <button type="button" className="btn self-start" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}

export function BudgetsForm({ rows, showHead = true }: { rows: { id: string; name: string; head: string; budget: string }[]; showHead?: boolean }) {
  const [state, action] = useActionState(saveBudgets, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <div className="tblwrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Department</th>
              {showHead && <th>Head</th>}
              <th style={{ width: 220 }}>Budget (optional)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td style={{ fontWeight: 600 }}>{d.name}</td>
                {showHead && <td className={d.head ? undefined : "muted"}>{d.head || "Team Principal or supervisor"}</td>}
                <td>
                  <label htmlFor={`b-${d.id}`} className="sr-only-label">
                    {d.name} budget
                  </label>
                  <input id={`b-${d.id}`} name={`budget_${d.id}`} className="inp" inputMode="decimal" defaultValue={d.budget} placeholder="Not set: shows spend only" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SubmitButton className="btn btn-primary self-start">Save budgets</SubmitButton>
    </form>
  );
}

export function AddDepartmentButton() {
  return (
    <DialogForm buttonLabel="Add department" buttonClass="btn" title="Add a department" action={addDepartment} submitLabel="Add">
      <div>
        <label className="lbl" htmlFor="ad-n">
          Name
        </label>
        <input id="ad-n" name="name" className="inp" required />
      </div>
    </DialogForm>
  );
}

export function AddSupplierButton() {
  return (
    <DialogForm buttonLabel="Add supplier" buttonClass="btn" title="Add a supplier" action={addSupplier} submitLabel="Add">
      <div>
        <label className="lbl" htmlFor="as-n">
          Name
        </label>
        <input id="as-n" name="name" className="inp" required />
      </div>
    </DialogForm>
  );
}

export function SupplierEdit({ supplier }: { supplier: { id: string; name: string; is_sponsor: boolean; default_sponsorship: string; default_discount_percent: number | null } }) {
  return (
    <div className="flex flex-wrap gap-2">
      <DialogForm buttonLabel="Edit" title={`Edit ${supplier.name}`} action={updateSupplier}>
        <input type="hidden" name="supplier_id" value={supplier.id} />
        <label className="flex items-center gap-2.5" style={{ minHeight: 44 }}>
          <input type="checkbox" name="is_sponsor" className="chk" defaultChecked={supplier.is_sponsor} />
          This supplier is a sponsor
        </label>
        <div>
          <label className="lbl" htmlFor={`sd-${supplier.id}`}>
            Default sponsorship
          </label>
          <select id={`sd-${supplier.id}`} name="default_sponsorship" className="inp" defaultValue={supplier.default_sponsorship}>
            <option value="none">None</option>
            <option value="money">Store credit (add the balance with “Add money”)</option>
            <option value="partial">Discount</option>
          </select>
        </div>
        <div>
          <label className="lbl" htmlFor={`sp-${supplier.id}`}>
            Usual discount % <span className="opt">(partial only)</span>
          </label>
          <input id={`sp-${supplier.id}`} name="discount" className="inp" inputMode="decimal" defaultValue={supplier.default_discount_percent ?? ""} />
        </div>
      </DialogForm>
      {supplier.is_sponsor && (
        <DialogForm buttonLabel="Add money" title={`Add ${supplier.name} money`} action={logSponsorMoney} submitLabel="Add">
          <input type="hidden" name="supplier_id" value={supplier.id} />
          <div>
            <label className="lbl" htmlFor={`am-${supplier.id}`}>
              Amount
            </label>
            <input id={`am-${supplier.id}`} name="amount" className="inp" inputMode="decimal" placeholder="£" required />
          </div>
          <div>
            <label className="lbl" htmlFor={`an-${supplier.id}`}>
              Notes <span className="opt">(optional)</span>
            </label>
            <input id={`an-${supplier.id}`} name="notes" className="inp" />
          </div>
        </DialogForm>
      )}
    </div>
  );
}

/**
 * Start a new season, with the carry-over choices. Used on the Admin page and
 * in the sidebar's season dropdown ("+ Add new season").
 */
export function NewSeasonForm({
  suggested,
  toBuyCount,
  undeliveredCount,
  askToConfirm = true,
  onDone,
}: {
  suggested: string;
  toBuyCount: number;
  undeliveredCount: number;
  /** Ask "are you sure?" first. The sidebar's dialog already asks, so it turns this off. */
  askToConfirm?: boolean;
  onDone?: () => void;
}) {
  const [state, action] = useActionState(startNewSeason, undefined);
  useEffect(() => {
    if (state?.message) onDone?.();
  }, [state, onDone]);
  return (
    <form
      action={action}
      className="flex flex-col gap-2.5"
      style={{ padding: 14, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-2)" }}
      onSubmit={(e) => {
        if (askToConfirm && !window.confirm("Start the new season? The current one becomes read-only.")) e.preventDefault();
      }}
    >
      <FormMessage state={state} />
      <div>
        <label className="lbl" htmlFor="ns-n">
          New season
        </label>
        <input id="ns-n" name="name" className="inp" defaultValue={suggested} pattern="\d{4}/\d{2}" style={{ width: 140 }} required />
      </div>
      <label className="flex items-center gap-2.5" style={{ minHeight: 44 }}>
        <input type="checkbox" name="carry_to_buy" className="chk" defaultChecked />
        Carry over open to-buy items ({toBuyCount})
      </label>
      <label className="flex items-center gap-2.5" style={{ minHeight: 44 }}>
        <input type="checkbox" name="carry_undelivered" className="chk" defaultChecked />
        Carry over undelivered orders ({undeliveredCount})
      </label>
      <span className="muted" style={{ fontSize: 13 }}>
        Everything else stays in the current season, which becomes read-only. Budgets aren&apos;t copied; set them for the new season afterwards.
      </span>
      <SubmitButton className="btn btn-primary self-start">Start new season</SubmitButton>
    </form>
  );
}

export function RulesForm({ risk, vat }: { risk: number; vat: number }) {
  const [state, action] = useActionState(saveRules, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div>
        <label className="lbl" htmlFor="risk">
          Mark as at risk when the order-by date is within (days)
        </label>
        <input id="risk" name="at_risk_days" className="inp" inputMode="numeric" defaultValue={risk} style={{ width: 160 }} />
      </div>
      <div>
        <label className="lbl" htmlFor="vat">
          VAT rate (%)
        </label>
        <input id="vat" name="vat_rate_percent" className="inp" inputMode="decimal" defaultValue={vat} style={{ width: 120 }} />
        <p className="hint">Used for drafts and new requests. Submitted requests keep the rate they were made with.</p>
      </div>
      <SubmitButton className="btn btn-primary self-start">Save rules</SubmitButton>
    </form>
  );
}
