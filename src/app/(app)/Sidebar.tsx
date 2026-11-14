"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef } from "react";
import { Logo } from "@/components/Logo";
import { signOut } from "../(auth)/actions";
import { setSeason } from "./shell-actions";
import { NewSeasonForm } from "./admin/AdminForms";
import type { NewSeasonInfo } from "@/lib/season";

// The dropdown value that opens the "Add new season" dialog instead of switching.
const NEW_SEASON = "__new";

type NavItem = { href: string; label: string; count?: number };

export type SidebarProps = {
  fullName: string;
  roleText: string;
  seasons: { id: string; name: string }[];
  seasonId: string;
  isAdmin: boolean;
  isApprover: boolean;
  approvalCount: number;
  /** For the admin only: what "+ Add new season" needs. Null hides the option. */
  newSeason: NewSeasonInfo | null;
  /** The sidebar link the walkthrough is pointing at, if it's open. */
  highlight?: string | null;
  onTakeTour: () => void;
};

/** Is `href` the page we're on (or a page under it)? */
function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar(props: SidebarProps) {
  const pathname = usePathname();
  const seasonDialog = useRef<HTMLDialogElement>(null);
  const closeSeasonDialog = useCallback(() => seasonDialog.current?.close(), []);
  const main: NavItem[] = [
    { href: "/", label: "Dashboard" },
    { href: "/to-buy", label: "To-buy list" },
    { href: "/requests/new", label: "New request" },
    ...(props.isApprover ? [{ href: "/approvals", label: "Approvals", count: props.approvalCount }] : []),
    { href: "/past", label: "Past requests" },
    { href: "/calendar", label: "Calendar" },
    { href: "/reimbursements", label: "Reimbursements" },
    { href: "/sponsorship", label: "Sponsorship" },
    ...(props.isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  const link = (item: NavItem) => {
    // "New request" shouldn't light up "Dashboard"; request pages light up nothing else.
    const on = item.href === "/requests/new" ? pathname === "/requests/new" : isActive(pathname, item.href);
    const classes = [on ? "on" : "", props.highlight === item.href ? "hl" : ""].join(" ").trim();
    return (
      <Link key={item.href} href={item.href} className={classes || undefined} aria-current={on ? "page" : undefined}>
        {item.label}
        {item.count ? (
          <span className="count" aria-label={`${item.count} waiting`}>
            {item.count}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <nav aria-label="Main" className="app-nav">
      <div className="flex flex-col gap-2 px-3">
        <Link href="/" aria-label="Dashboard" style={{ display: "block", width: 150 }}>
          <Logo width={150} />
        </Link>
        <span className="muted" style={{ fontSize: 13 }}>
          Purchasing
        </span>
      </div>

      <form action={setSeason} className="px-3">
        <label className="lbl" htmlFor="season">
          Season
        </label>
        <select
          id="season"
          name="season_id"
          className="inp"
          // Keyed on the season so it resets after "+ Add new season" or a switch.
          key={props.seasonId}
          defaultValue={props.seasonId}
          onChange={(e) => {
            if (e.currentTarget.value === NEW_SEASON) {
              e.currentTarget.value = props.seasonId;
              seasonDialog.current?.showModal();
              return;
            }
            e.currentTarget.form?.requestSubmit();
          }}
        >
          {props.seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          {props.newSeason && <option value={NEW_SEASON}>+ Add new season</option>}
        </select>
        <noscript>
          <button type="submit" className="btn btn-small mt-2">
            Switch
          </button>
        </noscript>
      </form>

      {props.newSeason && (
        <dialog ref={seasonDialog} className="modal" aria-labelledby="ns-h">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="ns-h" className="section-title">
                Add a new season
              </h2>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
                The new season becomes the current one. The one you&apos;re in now becomes read-only. Choose what to bring over.
              </p>
            </div>
            <NewSeasonForm {...props.newSeason} askToConfirm={false} onDone={closeSeasonDialog} />
            <button type="button" className="btn self-start" onClick={closeSeasonDialog}>
              Cancel
            </button>
          </div>
        </dialog>
      )}

      <div className="nav flex flex-col gap-0.5">{main.map(link)}</div>

      <div className="nav mt-auto flex flex-col gap-0.5">
        {link({ href: "/settings", label: "Settings" })}
        <button
          type="button"
          className={`navbtn ${props.highlight === "tour" ? "hl" : ""}`}
          onClick={props.onTakeTour}
        >
          Take the tour
        </button>
      </div>

      <div className="flex flex-col gap-0.5 p-3" style={{ borderTop: "1px solid var(--border-row)" }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>{props.fullName}</span>
        <span className="muted" style={{ fontSize: 13 }}>
          {props.roleText}
        </span>
        <form action={signOut}>
          <button type="submit" className="linkbtn" style={{ fontSize: 13, marginTop: 4 }}>
            Sign out
          </button>
        </form>
      </div>
    </nav>
  );
}
