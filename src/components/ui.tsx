/**
 * Small presentational pieces used on many pages.
 * Server- and client-safe (no hooks).
 */
import { roleLabel, type RoleInfo } from "@/lib/format";
import { avatarColour, initials } from "@/lib/avatar";

export type PersonLike = {
  full_name: string | null;
  role: RoleInfo["role"];
  department?: { name: string } | null;
  department_name?: string | null;
  title?: string | null;
};

export function personRole(p: PersonLike | null | undefined): string {
  if (!p) return "";
  return roleLabel({ role: p.role, department_name: p.department_name ?? p.department?.name ?? null, title: p.title });
}

/** A person's full name, with their role as secondary text underneath. */
export function Person({ person }: { person: PersonLike | null | undefined }) {
  if (!person) return <span className="muted">Unknown</span>;
  return (
    <>
      {person.full_name ?? "Invited member"}
      <div className="sub">{personRole(person)}</div>
    </>
  );
}

/** A person inline: "Full Name (Role)". */
export function personInline(p: PersonLike | null | undefined): string {
  if (!p) return "Someone";
  return `${p.full_name ?? "Invited member"} (${personRole(p)})`;
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="page-title">{title}</h1>
        {subtitle && (
          <p className="muted" style={{ maxWidth: 760 }}>
            {subtitle}
          </p>
        )}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** A notice shown at the top of a page after a redirect (?notice=...). */
export function Notice({ text, tone = "ok" }: { text?: string | null; tone?: "ok" | "warn" | "danger" | "info" }) {
  if (!text) return null;
  return (
    <p role="status" className={`banner banner-${tone}`}>
      {text}
    </p>
  );
}

/**
 * A small ⓘ button that shows an explanation while hovered or focused.
 * Works with the keyboard too: tabbing to the button opens it.
 */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="tip tip-sm">
      <button type="button" aria-label={label}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="11" x2="12" y2="17" />
          <line x1="12" y1="7" x2="12" y2="7.01" />
        </svg>
      </button>
      <span className="tipbox" role="tooltip">
        {children}
      </span>
    </span>
  );
}

/**
 * A member's profile picture: their photo if they've uploaded one, otherwise
 * their initials on their own colour (see lib/avatar.ts).
 */
export function Avatar({
  name,
  colourSlot,
  url,
  size = 36,
}: {
  name: string;
  colourSlot: number;
  url?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, flex: `0 0 ${size}px` };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL
    return <img src={url} alt="" className="avatar" style={{ ...style, objectFit: "cover" }} />;
  }
  return (
    <span className="avatar" aria-hidden="true" style={{ ...style, background: avatarColour(colourSlot), fontSize: Math.round(size * 0.4) }}>
      {initials(name)}
    </span>
  );
}

/**
 * A summary box: a small label, a big figure, and an ⓘ in the top-right
 * corner that explains it on hover. Used on the dashboard and Sponsorship.
 */
export function StatCard({ label, value, info, highlight }: { label: string; value: React.ReactNode; info: string; highlight?: boolean }) {
  return (
    <div className="card flex flex-col gap-1.5" style={{ padding: 16, borderColor: highlight ? "var(--primary)" : undefined }}>
      <div className="flex items-center justify-between gap-2">
        <span className="kicker">{label}</span>
        <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>
      </div>
      <span style={{ fontWeight: 700, fontSize: 25 }}>{value}</span>
    </div>
  );
}
