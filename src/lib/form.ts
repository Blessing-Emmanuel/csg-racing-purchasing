/** The value a Server Action returns to its form, shown by <FormMessage>. */
export type FormState = { error?: string; message?: string } | undefined;

/** Reads a trimmed string from a form field ("" when missing). */
export function field(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

/** Reads a checkbox (true when ticked). */
export function checkbox(formData: FormData, name: string): boolean {
  return formData.get(name) === "on" || formData.get(name) === "true";
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/** Only allow redirects to paths inside this app ("/x", not "//evil.com"). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export const MIN_PASSWORD_LENGTH = 10;
