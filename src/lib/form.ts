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

// The uni's two email domains deliver to the same mailbox, so
// name@city.ac.uk and name@citystgeorges.ac.uk are the same person.
const UNI_DOMAINS = ["city.ac.uk", "citystgeorges.ac.uk"];

/**
 * Every spelling of an email that belongs to the same person: for a uni
 * address that's both domains, otherwise just the address itself.
 */
export function emailVariants(email: string): string[] {
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1);
  if (at < 1 || !UNI_DOMAINS.includes(domain)) return [email];
  const local = email.slice(0, at);
  return UNI_DOMAINS.map((d) => `${local}@${d}`);
}

/** Only allow redirects to paths inside this app ("/x", not "//evil.com"). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export const MIN_PASSWORD_LENGTH = 10;
