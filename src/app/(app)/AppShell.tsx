"use client";

import { useCallback, useEffect, useState } from "react";
import { Sidebar, type SidebarProps } from "./Sidebar";
import { OPEN_TOUR_EVENT, Tour, TOUR_STEPS } from "./Tour";
import { completeTour } from "./settings/actions";

// Remembers in this browser whether the sidebar was closed.
const NAV_CLOSED_KEY = "sidebar-closed";

/**
 * The sidebar plus the page, and the walkthrough. The walkthrough opens by
 * itself on someone's first sign-in, and again from "Take the tour" in the
 * sidebar or in Settings.
 */
export function AppShell({
  sidebar,
  readOnlySeason,
  showTourOnStart,
  overdueCap,
  children,
}: {
  sidebar: Omit<SidebarProps, "highlight" | "onTakeTour" | "onClose">;
  readOnlySeason: string | null;
  showTourOnStart: boolean;
  overdueCap: number;
  children: React.ReactNode;
}) {
  const [tourStep, setTourStep] = useState<number | null>(showTourOnStart ? 0 : null);
  const [tourSaved, setTourSaved] = useState(!showTourOnStart);

  const openTour = useCallback(() => setTourStep(0), []);
  const closeTour = useCallback(() => {
    setTourStep(null);
    if (!tourSaved) {
      setTourSaved(true);
      void completeTour();
    }
  }, [tourSaved]);

  useEffect(() => {
    window.addEventListener(OPEN_TOUR_EVENT, openTour);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, openTour);
  }, [openTour]);

  const highlight = tourStep === null ? null : TOUR_STEPS[tourStep].highlight;

  // The sidebar can be closed to give the page more room. It opens again from
  // the button at the top left, and always shows during the walkthrough.
  const [navClosed, setNavClosed] = useState(false);
  useEffect(() => {
    // Read the saved choice after the first render (localStorage is browser-only).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from localStorage once
    setNavClosed(localStorage.getItem(NAV_CLOSED_KEY) === "1");
  }, []);
  const setClosed = (closed: boolean) => {
    setNavClosed(closed);
    localStorage.setItem(NAV_CLOSED_KEY, closed ? "1" : "0");
  };
  const showNav = !navClosed || tourStep !== null;

  // With the sidebar closed, the open button stays out of the way of the page:
  // always shown at the top, hidden while scrolling down, shown briefly when
  // scrolling up, then fades out again after a moment.
  const [openBtn, setOpenBtn] = useState<"top" | "shown" | "hidden">("top");

  // "Back to top" arrow in the bottom right, once the page has been scrolled
  // down a little. It scrolls smoothly back up.
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 200);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (showNav) return;
    let lastY = window.scrollY;
    let fadeTimer: number | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      window.clearTimeout(fadeTimer);
      if (y < 40) setOpenBtn("top");
      else if (y < lastY) {
        setOpenBtn("shown");
        fadeTimer = window.setTimeout(() => setOpenBtn((v) => (v === "shown" ? "hidden" : v)), 1500);
      } else setOpenBtn("hidden");
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(fadeTimer);
    };
  }, [showNav]);

  return (
    <div className="app-shell">
      {showNav && <Sidebar {...sidebar} highlight={highlight} onTakeTour={openTour} onClose={() => setClosed(true)} />}
      <main className="app-main" id="main" aria-hidden={tourStep !== null ? true : undefined}>
        {!showNav && (
          <button type="button" className={`nav-toggle nav-open nav-open-${openBtn}`} aria-label="Open sidebar" title="Open sidebar" onClick={() => setClosed(false)}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
          </button>
        )}
        <div className="app-content">
          {readOnlySeason && (
            <p role="status" className="banner banner-info">
              You&apos;re looking at {readOnlySeason}. Past seasons are read-only. Switch season in the sidebar to make changes.
            </p>
          )}
          {children}
        </div>
      </main>
      <button
        type="button"
        className={`to-top ${showTop ? "" : "to-top-hidden"}`}
        aria-label="Back to top"
        title="Back to top"
        tabIndex={showTop ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="12" y1="19" x2="12" y2="5" />
          <polyline points="5 12 12 5 19 12" />
        </svg>
      </button>
      {tourStep !== null && <Tour step={tourStep} onStep={setTourStep} onClose={closeTour} overdueCap={overdueCap} />}
    </div>
  );
}
