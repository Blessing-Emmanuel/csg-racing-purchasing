"use client";
import { useActionState } from "react";
import { signUp } from "../actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import { MIN_PASSWORD_LENGTH } from "@/lib/form";

export function SignupForm({ token, uniEmail, roleLabel }: { token: string; uniEmail: string; roleLabel: string }) {
  const [state, action] = useActionState(signUp, undefined);
  return (
    <form action={action} className="card auth-card" aria-labelledby="su-h">
      <div className="flex flex-col gap-1.5">
        <h1 id="su-h" className="auth-title">
          Set up your account
        </h1>
        <p className="muted">
          The admin invited you as <strong style={{ color: "var(--text)" }}>{roleLabel}</strong>. This link works once
          and expires 7 days after it was sent.
        </p>
      </div>
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="lbl" htmlFor="uni">
          Uni email
        </label>
        <input id="uni" className="inp" value={uniEmail} disabled />
        <p className="hint">Set by the admin. You can&apos;t change it.</p>
      </div>
      <div>
        <label className="lbl" htmlFor="fn">
          Full name
        </label>
        <input id="fn" name="full_name" className="inp" placeholder="First and last name" autoComplete="name" required />
        <p className="hint">Shown with your requests, comments and approvals. You can change it later in Settings.</p>
      </div>
      <div>
        <label className="lbl" htmlFor="bk">
          Backup email
        </label>
        <input
          id="bk"
          name="backup_email"
          className="inp"
          type="email"
          placeholder="An address you'll keep after uni"
          required
        />
        <p className="hint">
          We&apos;ll send a confirmation link to this address. Your account keeps working through it after your uni
          email is closed.
        </p>
      </div>
      <div>
        <label className="lbl" htmlFor="pw1">
          Password
        </label>
        <input
          id="pw1"
          name="password"
          className="inp"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <p className="hint">At least {MIN_PASSWORD_LENGTH} characters.</p>
      </div>
      <div>
        <label className="lbl" htmlFor="pw2">
          Confirm password
        </label>
        <input id="pw2" name="confirm" className="inp" type="password" autoComplete="new-password" required />
      </div>
      <SubmitButton pendingText="Creating your account…">Create account</SubmitButton>
    </form>
  );
}
