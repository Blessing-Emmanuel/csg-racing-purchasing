/**
 * Formatting helpers for money, dates and people. Safe to use on the server
 * and in the browser.
 *
 * House style: UK English, GBP shown as £1,234.56, dates as 14 Nov 2026,
 * Europe/London time.
 */

export const TIME_ZONE = "Europe/London";

// ------------------------------------------------------------------ money

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** 123456 → "£1,234.56" */
export function formatPence(pence: number | null | undefined): string {
  return gbp.format((pence ?? 0) / 100);
}

/**
 * Turns what someone typed ("£1,234.5", "12", "0.99") into whole pence.
 * Returns null when it isn't a valid amount. Works on the digits as text, so
 * there are no floating-point rounding surprises.
 */
export function parsePounds(input: string | null | undefined): number | null {
  if (input == null) return null;
  const cleaned = input.replace(/[£$€¥,\s]/g, "");
  if (cleaned === "") return null;
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const pounds = Number(match[1]);
  const pence = Number((match[2] ?? "").padEnd(2, "0"));
  return pounds * 100 + pence;
}

/** 123456 → "1234.56", for putting a stored amount back into an input. */
export function penceToInput(pence: number | null | undefined): string {
  if (pence == null) return "";
  return (pence / 100).toFixed(2);
}

// ------------------------------------------------------------------ dates

/** Today's date in London as "YYYY-MM-DD". */
export function londonToday(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

/** Parses "YYYY-MM-DD" as a calendar date (noon UTC, so no time zone can shift the day). */
function parseDay(day: string): Date {
  return new Date(`${day.slice(0, 10)}T12:00:00Z`);
}

/** "2026-11-14" → "14 Nov 2026" */
export function formatDate(day: string | null | undefined): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    parseDay(day),
  );
}

/** "2026-11-14" → "14 Nov" */
export function formatShortDate(day: string | null | undefined): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(parseDay(day));
}

/** A timestamp → "14 Nov 2026, 18:02" in London time. */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(ts));
}

/** A timestamp → "14 Nov, 18:02" in London time. */
export function formatShortDateTime(ts: string | null | undefined): string {
  if (!ts) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(ts));
}

/** A timestamp → "HH:MM" in London time. */
export function formatTime(ts: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE }).format(
    new Date(ts),
  );
}

/** A timestamp → its London calendar date, "YYYY-MM-DD". */
export function londonDay(ts: string): string {
  return londonToday(new Date(ts));
}

/** Adds (or with a negative number, takes away) days from "YYYY-MM-DD". */
export function addDays(day: string, days: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b ("YYYY-MM-DD"). Positive when b is later. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

/** 7 → "1 week", 10 → "10 days", 1 → "1 day" */
export function formatLeadTime(days: number | null | undefined): string {
  if (days == null) return "";
  if (days > 0 && days % 7 === 0) {
    const weeks = days / 7;
    return weeks === 1 ? "1 week" : `${weeks} weeks`;
  }
  return days === 1 ? "1 day" : `${days} days`;
}

// ------------------------------------------------------------------ people

export type RoleInfo = {
  role: "team_principal" | "supervisor" | "head";
  department_name?: string | null;
  /** A job title set by the admin (e.g. "Chassis Lead"), shown instead of the usual label. */
  title?: string | null;
};

/** The role as shown under a person's name: "Team Principal", "Electrical Head" ... */
export function roleLabel(m: RoleInfo): string {
  if (m.title) return m.title;
  if (m.role === "team_principal") return "Team Principal";
  if (m.role === "supervisor") return "Supervisor";
  return m.department_name ? `${m.department_name} Head` : "Head";
}

/** Two-letter initials for the activity avatars. */
export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
