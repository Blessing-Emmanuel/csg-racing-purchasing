"use client";

/* eslint-disable @next/next/no-img-element -- small static logo previews */
import { useActionState, useState, useTransition } from "react";
import { changeBackupEmail, changePassword, saveName, setTheme } from "./actions";
import { switchToBackupEmail } from "../admin/member-actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import { MIN_PASSWORD_LENGTH } from "@/lib/form";
import { OPEN_TOUR_EVENT } from "../Tour";

export function NameForm({ fullName, roleLabel }: { fullName: string; roleLabel: string }) {
  const [state, action] = useActionState(saveName, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <label className="lbl" htmlFor="dn">
            Display name
          </label>
          <input id="dn" name="full_name" className="inp" defaultValue={fullName} autoComplete="name" required />
          <p className="hint">Your full name. Shown with your requests, comments and approvals.</p>
        </div>
        <div>
          <label className="lbl" htmlFor="rl">
            Role
          </label>
          <input id="rl" className="inp" value={roleLabel} disabled />
          <p className="hint">Only the admin can change roles.</p>
        </div>
      </div>
      <SubmitButton className="btn btn-primary self-start">Save name</SubmitButton>
    </form>
  );
}

export function BackupEmailForm({ memberId, uniEmail, backupEmail, confirmed, pending, canSwitch }: { memberId: string; uniEmail: string; backupEmail: string | null; confirmed: boolean; pending: string | null; canSwitch: boolean }) {
  const [state, action] = useActionState(changeBackupEmail, undefined);
  const [switchState, switchAction] = useActionState(switchToBackupEmail, undefined);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        <FormMessage state={state} />
        <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <div>
            <label className="lbl" htmlFor="ue">
              Uni email
            </label>
            <input id="ue" className="inp" value={uniEmail} disabled />
            <p className="hint">Set by the admin.</p>
          </div>
          <div>
            <label className="lbl" htmlFor="be">
              Backup email{" "}
              {confirmed ? (
                <span className="pill s-approved" style={{ marginLeft: 6 }}>
                  Confirmed
                </span>
              ) : (
                <span className="pill s-changes" style={{ marginLeft: 6 }}>
                  Not confirmed
                </span>
              )}
            </label>
            <input id="be" name="backup_email" type="email" className="inp" defaultValue={pending ?? backupEmail ?? ""} />
            <p className="hint">
              {pending
                ? `Waiting for you to confirm ${pending}. ${backupEmail ? `${backupEmail} keeps working until then.` : ""}`
                : "We'll send a confirmation link to a new address. The old one keeps working until you confirm."}
            </p>
          </div>
        </div>
        <SubmitButton className="btn self-start">{pending ? "Send the link again" : "Change backup email"}</SubmitButton>
      </form>
      {canSwitch && (
        <form action={switchAction} className="flex flex-col gap-2">
          <FormMessage state={switchState} />
          <input type="hidden" name="member_id" value={memberId} />
          <p className="muted" style={{ fontSize: 13 }}>
            Leaving uni? Switch your account to your backup email so it keeps working after your uni email is closed. Emails will go there too.
          </p>
          <SubmitButton className="btn self-start">Use my backup email for my account</SubmitButton>
        </form>
      )}
    </div>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <label className="lbl" htmlFor="pc">
            Current password
          </label>
          <input id="pc" name="current" className="inp" type="password" autoComplete="current-password" required />
        </div>
        <div>
          <label className="lbl" htmlFor="pn">
            New password
          </label>
          <input id="pn" name="password" className="inp" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          <p className="hint">At least {MIN_PASSWORD_LENGTH} characters.</p>
        </div>
        <div>
          <label className="lbl" htmlFor="pr">
            Confirm new password
          </label>
          <input id="pr" name="confirm" className="inp" type="password" autoComplete="new-password" required />
        </div>
      </div>
      <SubmitButton className="btn self-start">Update password</SubmitButton>
    </form>
  );
}

type Theme = "light" | "dark" | "system";

/** Light / Dark / Match my device. Applies at once, and is saved to the account. */
export function ThemePicker({ current }: { current: Theme }) {
  const [theme, setLocal] = useState<Theme>(current);
  const [, startTransition] = useTransition();
  const pick = (t: Theme) => {
    setLocal(t);
    document.documentElement.setAttribute("data-theme", t);
    startTransition(() => setTheme(t));
  };
  const light = (
    <span className="prev" aria-hidden="true">
      <span style={{ width: "30%", background: "#FFFFFF", borderRight: "1px solid #E3E5E8", padding: "8px 6px", boxSizing: "border-box" }}>
        <img src="/logos/csg-logo-black.png" alt="" style={{ width: "100%", height: "auto", display: "block" }} />
      </span>
      <span style={{ flex: 1, background: "#F6F7F9", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "60%", borderRadius: 3, background: "#C9CED6" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#FFFFFF", border: "1px solid #E3E5E8" }} />
      </span>
    </span>
  );
  const dark = (
    <span className="prev" aria-hidden="true" style={{ borderColor: "#2B2F36" }}>
      <span style={{ width: "30%", background: "#1B1E24", borderRight: "1px solid #2B2F36", padding: "8px 6px", boxSizing: "border-box" }}>
        <img src="/logos/csg-logo-white.png" alt="" style={{ width: "100%", height: "auto", display: "block" }} />
      </span>
      <span style={{ flex: 1, background: "#121418", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "60%", borderRadius: 3, background: "#4B5260" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#1B1E24", border: "1px solid #2B2F36" }} />
      </span>
    </span>
  );
  const system = (
    <span className="prev" aria-hidden="true">
      <span style={{ flex: 1, background: "#F6F7F9", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "70%", borderRadius: 3, background: "#C9CED6" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#FFFFFF", border: "1px solid #E3E5E8" }} />
      </span>
      <span style={{ flex: 1, background: "#121418", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "70%", borderRadius: 3, background: "#4B5260" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#1B1E24", border: "1px solid #2B2F36" }} />
      </span>
    </span>
  );
  const tiles: [Theme, string, React.ReactNode][] = [
    ["light", "Light", light],
    ["dark", "Dark", dark],
    ["system", "Match my device", system],
  ];
  return (
    <div role="group" aria-labelledby="ap-h" className="flex flex-wrap gap-3">
      {tiles.map(([value, label, preview]) => (
        <button key={value} type="button" className={`tile ${theme === value ? "on" : ""}`} aria-pressed={theme === value} onClick={() => pick(value)}>
          {preview}
          {label}
        </button>
      ))}
    </div>
  );
}

export function TourAgainButton() {
  return (
    <button type="button" className="btn self-start" onClick={() => window.dispatchEvent(new Event(OPEN_TOUR_EVENT))}>
      Take the tour again
    </button>
  );
}
