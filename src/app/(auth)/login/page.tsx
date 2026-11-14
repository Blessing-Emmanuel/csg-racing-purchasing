import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

// Messages shown above the form after a redirect (?error=... or ?notice=...).
const NOTICES: Record<string, { text: string; tone: "danger" | "ok" }> = {
  inactive: { text: "Your account is inactive. Ask the admin if you need access again.", tone: "danger" },
  "reset-link": { text: "That reset link has expired or has already been used. Ask for a new one.", tone: "danger" },
  "confirm-link": { text: "That confirmation link has expired or has already been used.", tone: "danger" },
  "backup-confirmed": { text: "Backup email confirmed. You can sign in with either email.", tone: "ok" },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const key = (params.error ?? params.notice) as string | undefined;
  const notice = key ? NOTICES[key] : undefined;
  const next = typeof params.next === "string" ? params.next : undefined;
  return (
    <>
      {notice && (
        <p role="status" className={`banner ${notice.tone === "ok" ? "banner-ok" : "banner-danger"}`}>
          {notice.text}
        </p>
      )}
      <LoginForm next={next} />
      <p className="muted text-center" style={{ fontSize: 13, lineHeight: 1.45 }}>
        Access is invite-only. Ask the admin if you need an account.
      </p>
    </>
  );
}
