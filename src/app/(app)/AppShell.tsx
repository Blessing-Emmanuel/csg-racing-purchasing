"use client";

import { useState } from "react";
import { Sidebar, type SidebarProps } from "./Sidebar";

/**
 * The sidebar plus the page. Client-side only so the walkthrough (added in
 * Settings and walkthrough stage) can highlight sidebar items.
 */
export function AppShell({
  sidebar,
  readOnlySeason,
  children,
}: {
  sidebar: Omit<SidebarProps, "highlight" | "onTakeTour">;
  readOnlySeason: string | null;
  children: React.ReactNode;
}) {
  const [, setTourOpen] = useState(false);
  return (
    <div className="app-shell">
      <Sidebar {...sidebar} onTakeTour={() => setTourOpen(true)} />
      <main className="app-main" id="main">
        <div className="app-content">
          {readOnlySeason && (
            <p role="status" className="banner banner-info">
              You&apos;re looking at {readOnlySeason}. Past seasons are read-only. Switch season in the sidebar to make
              changes.
            </p>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
