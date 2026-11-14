import type { NextConfig } from "next";

// Cache Components is off: every page here depends on who is signed in, so
// pages are rendered per request (the classic App Router model).
const nextConfig: NextConfig = {
  // Do not write an AGENTS.md file during `next dev`.
  agentRules: false,
  // Keep the dev-mode badge away from the sidebar's Sign out link.
  devIndicators: { position: "bottom-right" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
