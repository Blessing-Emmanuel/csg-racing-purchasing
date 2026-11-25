"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** Fired to open the walkthrough (the sidebar's Take the tour button uses AppShell directly). */
export const OPEN_TOUR_EVENT = "open-tour";

/**
 * The walkthrough steps, in the same order as the sidebar. `highlight` is the
 * sidebar link to light up ("tour" is the Take the tour button). Keep each
 * step to a sentence or two.
 */
export const TOUR_STEPS: {
  highlight: string | null;
  /** The page the tour goes to for this step. */
  path: string;
  /** The section to light up on that page: its data-tour attribute. */
  target?: string;
  title: string;
  body: string;
}[] = [
  {
    highlight: null,
    path: "/",
    title: "Welcome to CSG Racing Purchasing",
    body: "This is where the team asks for things to be bought and follows them until they arrive. The tour takes about a minute.",
  },
  {
    highlight: "/",
    path: "/",
    target: "money",
    title: "Your dashboard",
    body: "See the team's budget, current balance and what's been spent and approved. The admin, Team Principal or Operations Head can set department budgets with Set budgets. Hover over any ⓘ to see what a figure means. Requests waiting for approval and your drafts are listed underneath.",
  },
  {
    highlight: "/requests/new",
    path: "/requests/new",
    target: "request-details",
    title: "Make a request",
    body: "Add each item with its part number, price and quantity, and where it ships from. If the price isn't in GBP, pick the currency and it's converted at today's rate. Drafts are only visible to you and save on their own.",
  },
  {
    highlight: "/active",
    path: "/active",
    target: "active-list",
    title: "Two approvals",
    body: "Every request needs Team Principal Approval, then Supervisor Approval. If changes are asked for, fix them and resubmit. Follow everything that's in progress under Active requests.",
  },
  {
    highlight: "/active",
    path: "/active",
    target: "active-list",
    title: "Prove it arrived",
    body: "Once it's ordered and arrives, upload a photo of it and someone else confirms it. You'll get a reminder if it's overdue.",
  },
  {
    highlight: "/to-buy",
    path: "/to-buy",
    target: "to-buy-add",
    title: "The to-buy wishlist",
    body: "Note down anything you'll need with just a name and department. It's shared with everyone, and you can turn items into a request when you're ready.",
  },
  {
    highlight: "/calendar",
    path: "/calendar",
    target: "calendar",
    title: "Order on time",
    body: "The calendar shows when to order by, when things are needed and when they're expected, so long lead times aren't missed.",
  },
  {
    highlight: "/reimbursements",
    path: "/reimbursements",
    target: "claim-form",
    title: "Paid for something yourself?",
    body: "Claim it back under Reimbursements with proof of payment showing your full name and the last 4 digits of your card number. Claims go through the same two approvals.",
  },
  {
    highlight: "/sponsorship",
    path: "/sponsorship",
    target: "sponsorship-actions",
    title: "Sponsorship",
    body: "Log free items, discounts, store credit and cash from sponsors. Store credit and cash are added to the team budget.",
  },
  {
    highlight: "/past",
    path: "/past",
    target: "past-list",
    title: "Past requests",
    body: "Finished requests are kept here. Copy one back to the wishlist to buy the same things again.",
  },
  {
    highlight: "tour",
    path: "/settings",
    target: "profile",
    title: "That's it",
    body: "Change your display name, photo, email, password or theme in Settings, and replay this tour any time from Take the tour. The ☰ button hides the sidebar when you need more room.",
  },
];

/** The dimmed overlay and step card. The highlighted sidebar item sits above the dim. */
export function Tour({ step, onStep, onClose }: { step: number; onStep: (n: number) => void; onClose: () => void }) {
  const pathname = usePathname();
  const card = useRef<HTMLDivElement>(null);
  const s = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;
  const body = s.body;

  // Move focus into the card, close on Escape, and scroll the highlighted item into view (phones).
  useEffect(() => {
    card.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    document.querySelector(".app-nav .hl")?.scrollIntoView({ block: "center", behavior: "smooth" });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, onClose]);

  // Light up this step's section of the page (above the dim) and scroll to it.
  // AppShell has already sent us to the step's page; the section may take a
  // moment to appear, so keep looking for up to two seconds.
  useEffect(() => {
    if (!s.target) return;
    let found: HTMLElement | null = null;
    let tries = 0;
    const timer = window.setInterval(() => {
      found = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
      if (found || ++tries > 20) {
        window.clearInterval(timer);
        found?.classList.add("tour-target");
        found?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 100);
    return () => {
      window.clearInterval(timer);
      document.querySelectorAll(".tour-target").forEach((el) => el.classList.remove("tour-target"));
    };
  }, [s.target, pathname]);

  return (
    <>
      <div aria-hidden="true" style={{ position: "fixed", inset: 0, background: "var(--overlay)", zIndex: 50 }} />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-h"
        className="flex flex-col gap-3.5"
        style={{
          position: "fixed",
          zIndex: 52,
          // Bottom right, so it covers as little of the highlighted section as possible.
          bottom: 24,
          right: 24,
          width: 440,
          maxWidth: "calc(100% - 32px)",
          boxSizing: "border-box",
          background: "var(--surface)",
          borderRadius: 14,
          padding: 28,
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 13, color: "var(--primary)", textTransform: "uppercase", letterSpacing: ".05em" }}>
          Step {step + 1} of {TOUR_STEPS.length}
        </span>
        <h2 id="tour-h" style={{ fontWeight: 700, fontSize: 23 }}>
          {s.title}
        </h2>
        <p style={{ fontSize: 16, lineHeight: 1.55, color: "var(--text-2)" }}>{body}</p>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {TOUR_STEPS.map((_, i) => (
            <span key={i} className={`tour-dot ${i === step ? "on" : ""}`} />
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="linkbtn" onClick={onClose}>
            Skip tour
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn" disabled={step === 0} onClick={() => onStep(step - 1)}>
              Back
            </button>
            {last ? (
              <button type="button" className="btn btn-primary" data-autofocus onClick={onClose}>
                Start using the app
              </button>
            ) : (
              <button type="button" className="btn btn-primary" data-autofocus onClick={() => onStep(step + 1)}>
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
