import type { Metadata } from "next";
import Link from "next/link";
import { findInvite } from "@/lib/invites";
import { roleLabel } from "@/lib/format";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Set up your account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const { token } = await searchParams;
  const invite = typeof token === "string" ? await findInvite(token) : null;

  if (!invite?.member || typeof token !== "string") {
    return (
      <div className="card auth-card">
        <h1 className="auth-title">This invite link doesn&apos;t work</h1>
        <p className="muted">It may have expired or already been used. Ask the admin to send you a new one.</p>
        <Link href="/login">Go to sign in</Link>
      </div>
    );
  }

  const label = roleLabel({ role: invite.member.role, department_name: invite.member.department?.name, title: invite.member.title });
  return (
    <>
      <SignupForm token={token} uniEmail={invite.member.uni_email} roleLabel={label} />
      <div className="card banner-info flex flex-col gap-1.5" role="status" style={{ padding: "16px 18px" }}>
        <span style={{ fontWeight: 600 }}>Next: confirm your backup email</span>
        <span style={{ fontSize: 14, lineHeight: 1.45 }}>
          Until it&apos;s confirmed, the dashboard shows a reminder. Sign in with either email afterwards.
        </span>
      </div>
    </>
  );
}
