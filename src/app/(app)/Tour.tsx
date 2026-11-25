"use client";

import { useEffect, useRef } from "react";

/** Fired by "Take the tour again" in Settings to open the walkthrough. */
export const OPEN_TOUR_EVENT = "open-tour";

/**
 * The 8 walkthrough steps (spec §16). `highlight` is the sidebar link to
 * light up ("tour" is the Take the tour button).
 */
export const TOUR_STEPS: { highlight: string | null; title: string; body: string }[] = [
  {
    highlight: null,
    title: "Welcome to CSG Racing Purchasing",
    body: "This is where department heads ask for things to be bought and track them until they arrive. The tour takes about a minute.",
  },
  {
    highlight: "/to-buy",
    title: "Jot it down on the to-buy wishlist",
    body: "Add anything you'll need with just a name and department. It's shared, so everyone can see it. Turn items into a request when you're ready.",
  },
  {
    highlight: "/requests/new",
    title: "Make a request",
    body: "Add the items, prices and dates. Drafts save on their own. Once everything required is filled in, submit it.",
  },
  {
    highlight: "/",
    title: "Two approvals",
    body: "Every request needs Team Principal Approval, then Supervisor Approval. If either asks for changes, fix it and it goes back to them. The supervisor then places the order.",
  },
  {
    highlight: "/",
    title: "Prove it arrived",
    body: "When something arrives, upload a photo of it. Someone else confirms the photo. With 3 overdue proofs you can't submit new requests.",
  },
  {
    highlight: "/calendar",
    title: "Order on time",
    body: "Requests are sorted by urgency, and the calendar shows order-by dates and expected arrivals, so long lead times aren't missed.",
  },
  {
    highlight: "/reimbursements",
    title: "Paid for something yourself?",
    body: "Claim it back under Reimbursements. Claims go through the same two approvals, then the supervisor pays you back.",
  },
  {
    highlight: "tour",
    title: "That's it",
    body: "You can replay this tour any time from Take the tour, and change your name, email, password or theme in Settings.",
  },
];

/** The dimmed overlay and step card. The highlighted sidebar item sits above the dim. */
export function Tour({ step, onStep, onClose, overdueCap }: { step: number; onStep: (n: number) => void; onClose: () => void; overdueCap: number }) {
  const card = useRef<HTMLDivElement>(null);
  const s = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;
  const body = s.body.replace("With 3 overdue", `With ${overdueCap} overdue`);

  // Move focus into the card, close on Escape, and scroll the highlighted item into view (phones).
  useEffect(() => {
    card.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    document.querySelector(".nav .hl")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, onClose]);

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
          top: "max(16px, 15vh)",
          left: "50%",
          transform: "translateX(-50%)",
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
