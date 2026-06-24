import { defineConfig } from "vitest/config";
import dotenv from "dotenv";

// Load candidate-provided DB connection from .env.local before tests run.
dotenv.config({ path: ".env.local" });

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Boots `next dev` once for the HTTP API tests (tests/api.notes.test.ts).
    globalSetup: ["tests/setup/dev-server.ts"],
    // Test files seed/clean committed rows in one shared DB, so they must not
    // run concurrently (otherwise one file's cleanup wipes another's fixtures).
    fileParallelism: false,
    hookTimeout: 90_000,
    testTimeout: 30_000,
  },
});
