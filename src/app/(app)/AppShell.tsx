"use client";

import { useCallback, useEffect, useState } from "react";
import { Sidebar, type SidebarProps } from "./Sidebar";
import { OPEN_TOUR_EVENT, Tour, TOUR_STEPS } from "./Tour";
import { completeTour } from "./settings/actions";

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
  sidebar: Omit<SidebarProps, "highlight" | "onTakeTour">;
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

  return (
    <div className="app-shell">
      <Sidebar {...sidebar} highlight={highlight} onTakeTour={openTour} />
      <main className="app-main" id="main" aria-hidden={tourStep !== null ? true : undefined}>
        <div className="app-content">
          {readOnlySeason && (
            <p role="status" className="banner banner-info">
              You&apos;re looking at {readOnlySeason}. Past seasons are read-only. Switch season in the sidebar to make changes.
            </p>
          )}
          {children}
        </div>
      </main>
      {tourStep !== null && <Tour step={tourStep} onStep={setTourStep} onClose={closeTour} overdueCap={overdueCap} />}
    </div>
  );
}
