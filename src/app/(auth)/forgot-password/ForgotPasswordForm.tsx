"use client";
import Link from "next/link";
import { useActionState } from "react";
import { forgotPassword } from "../actions";
import { FormMessage, SubmitButton } from "@/components/forms";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPassword, undefined);
  return (
    <form action={action} className="card auth-card" aria-labelledby="fp-h">
      <div className="flex flex-col gap-1.5">
        <h1 id="fp-h" className="auth-title">
          Forgot your password?
        </h1>
        <p className="muted">Enter your uni or backup email. We&apos;ll send a reset link to both addresses.</p>
      </div>
      <FormMessage state={state} />
      <div>
        <label className="lbl" htmlFor="em">
          Email
        </label>
        <input id="em" name="email" className="inp" type="email" autoComplete="username" required />
      </div>
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      <Link href="/login" className="self-center" style={{ fontSize: 14 }}>
        Back to sign in
      </Link>
    </form>
  );
}
