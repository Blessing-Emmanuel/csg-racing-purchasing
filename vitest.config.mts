import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // Database tests share one local database, so run files one at a time.
    fileParallelism: false,
    testTimeout: 20000,
  },
});
