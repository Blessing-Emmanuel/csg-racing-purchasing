import type { NextConfig } from "next";

// Cache Components is off: every page here depends on who is signed in, so
// pages are rendered per request (the classic App Router model).
const nextConfig: NextConfig = {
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
