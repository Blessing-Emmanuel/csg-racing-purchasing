import "server-only";
import { Resend } from "resend";

/**
 * Sends short notification emails through Resend.
 *
 * Every email has the same shape: a few lines saying what happened, and a
 * link. With no RESEND_API_KEY set (local development), emails are printed to
 * the server console instead, so links can be copied from the terminal.
 *
 * Sending never throws: a failed email is logged and the action that caused
 * it still succeeds.
 */

export type Email = {
  to: string | string[];
  subject: string;
  /** Plain-text paragraphs. */
  lines: string[];
  link?: { label: string; url: string };
};

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function toText(email: Email): string {
  const parts = [...email.lines];
  if (email.link) parts.push(`${email.link.label}: ${email.link.url}`);
  parts.push("CSG Racing Purchasing");
  return parts.join("\n\n");
}

function toHtml(email: Email): string {
  const paras = email.lines
    .map((l) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#16181D">${escapeHtml(l)}</p>`)
    .join("");
  const button = email.link
    ? `<p style="margin:20px 0"><a href="${escapeHtml(email.link.url)}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#1D4ED8;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px">${escapeHtml(email.link.label)}</a></p>`
    : "";
  return `<div style="font-family:Inter,system-ui,sans-serif;max-width:520px;padding:8px">${paras}${button}<p style="margin:24px 0 0;font-size:12px;color:#5B6270">CSG Racing Purchasing</p></div>`;
}

export async function sendEmail(email: Email): Promise<void> {
  const to = (Array.isArray(email.to) ? email.to : [email.to]).filter(Boolean);
  if (to.length === 0) return;

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[email] To: ${to.join(", ")}\n[email] Subject: ${email.subject}\n${toText(email)}\n`);
    return;
  }

  try {
    const resend = new Resend(key);
    const { error } = await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "CSG Racing Purchasing <purchasing@csg.racing>",
      to,
      subject: email.subject,
      text: toText(email),
      html: toHtml(email),
    });
    if (error) console.error("[email] Resend error:", error);
  } catch (e) {
    console.error("[email] Failed to send:", e);
  }
}

/** Sends one email per recipient so people don't see each other's addresses. */
export async function sendEach(recipients: (string | null | undefined)[], email: Omit<Email, "to">) {
  const unique = [...new Set(recipients.filter((r): r is string => !!r))];
  await Promise.all(unique.map((to) => sendEmail({ ...email, to })));
}
