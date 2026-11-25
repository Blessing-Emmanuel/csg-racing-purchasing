"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn } from "../actions";
import { FormMessage, SubmitButton } from "@/components/forms";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, undefined);
  return (
    <form action={action} className="card auth-card" aria-labelledby="si-h">
      <h1 id="si-h" className="auth-title">
        Sign in
      </h1>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label className="lbl" htmlFor="em">
          Email
        </label>
        <input
          id="em"
          name="email"
          className="inp"
          type="email"
          autoComplete="username"
          placeholder="Uni or backup email"
          required
        />
      </div>
      <div>
        <label className="lbl" htmlFor="pw">
          Password
        </label>
        <input id="pw" name="password" className="inp" type="password" autoComplete="current-password" required />
      </div>
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
      <Link href="/forgot-password" className="self-center" style={{ fontSize: 14 }}>
        Forgot password?
      </Link>
      <p className="muted text-center" style={{ fontSize: 12, lineHeight: 1.45 }}>
        Reset links go to both your uni and backup emails.
      </p>
    </form>
  );
}
