// Imported from `playwright/test` (provided by the globally-installed
// `playwright` package) so the e2e layer needs no entry in package.json.
// Run with: NODE_PATH=<global node_modules> npx --no-install playwright test
import { defineConfig } from "playwright/test";
import dotenv from "dotenv";

// Loaded so the e2e workers can mint JWTs (SUPABASE_JWT_SECRET) and seed via
// DATABASE_URL, same as the vitest suite.
dotenv.config({ path: ".env.local" });

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  use: { baseURL: process.env.API_BASE_URL ?? "http://localhost:3000" },
  // Auto-start `next dev`; reuse it if one is already running.
  webServer: {
    command: "node node_modules/next/dist/bin/next dev -p 3000",
    url: process.env.API_BASE_URL ?? "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
