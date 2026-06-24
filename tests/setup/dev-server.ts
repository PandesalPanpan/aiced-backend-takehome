import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

// Vitest globalSetup: boot `next dev` once for the HTTP API tests and tear it
// down afterward. The DB-layer tests don't need it, but starting it is cheap
// and keeps a single config.

export const BASE_URL = process.env.API_BASE_URL ?? "http://localhost:3000";

const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");

async function waitForReady(url: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      // Any HTTP response means the server is up and the route compiled.
      if (res.status > 0) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`dev server did not become ready at ${url} within ${timeoutMs}ms`);
}

export default async function setup() {
  // If something is already serving (e.g. Playwright's webServer), reuse it.
  try {
    await fetch(BASE_URL);
    return () => {};
  } catch {
    // need to start our own
  }

  const child: ChildProcess = spawn(process.execPath, [nextBin, "dev", "-p", "3000"], {
    cwd: process.cwd(),
    stdio: "ignore",
    env: process.env,
  });

  await waitForReady(`${BASE_URL}/api/documents`);

  return async () => {
    child.kill();
  };
}
