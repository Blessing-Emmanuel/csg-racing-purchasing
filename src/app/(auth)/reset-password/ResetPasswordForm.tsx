"use client";
import { useActionState } from "react";
import { resetPassword } from "../actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import { MIN_PASSWORD_LENGTH } from "@/lib/form";

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPassword, undefined);
  return (
    <form action={action} className="card auth-card" aria-labelledby="rp-h">
      <h1 id="rp-h" className="auth-title">
        Choose a new password
      </h1>
      <FormMessage state={state} />
      <div>
        <label className="lbl" htmlFor="pw1">
          New password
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
          Confirm new password
        </label>
        <input id="pw2" name="confirm" className="inp" type="password" autoComplete="new-password" required />
      </div>
      <SubmitButton pendingText="Saving…">Save password</SubmitButton>
    </form>
  );
}
