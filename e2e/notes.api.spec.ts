import { test, expect } from "playwright/test";
import { asOwner, pool, ALICE, BOB, ACME, GLOBEX } from "../tests/helpers";
import { mintToken } from "../tests/jwt";

// End-to-end coverage of /api/notes via Playwright's APIRequestContext, against
// a real `next dev` server (started by playwright.config.ts) + Supabase RLS.
// A focused subset of the happy/edge cases in tests/api.notes.test.ts.

test.beforeAll(async () => {
  await asOwner("delete from notes");
  await asOwner("insert into notes (group_id, author_id, body) values ($1, $2, 'Acme e2e note')", [ACME, ALICE]);
  await asOwner("insert into notes (group_id, author_id, body) values ($1, $2, 'Globex e2e note')", [GLOBEX, BOB]);
});

test.afterAll(async () => {
  await asOwner("delete from notes");
  await pool.end();
});

const alice = () => ({ Authorization: `Bearer ${mintToken(ALICE)}` });

test("GET returns only the caller's group notes", async ({ request }) => {
  const res = await request.get("/api/notes", { headers: alice() });
  expect(res.status()).toBe(200);
  const { notes } = await res.json();
  expect(notes.length).toBeGreaterThan(0);
  expect(notes.every((n: { group_id: string }) => n.group_id === ACME)).toBe(true);
});

test("POST creates a note in the caller's group", async ({ request }) => {
  const res = await request.post("/api/notes", {
    headers: alice(),
    data: { group_id: ACME, body: "e2e create" },
  });
  expect(res.status()).toBe(201);
  const { note } = await res.json();
  expect(note.group_id).toBe(ACME);
  expect(note.author_id).toBe(ALICE);
});

test("POST into another group is blocked by RLS (403)", async ({ request }) => {
  const res = await request.post("/api/notes", {
    headers: alice(),
    data: { group_id: GLOBEX, body: "sneaky" },
  });
  expect(res.status()).toBe(403);
});

test("POST with invalid input is rejected (400)", async ({ request }) => {
  const res = await request.post("/api/notes", {
    headers: alice(),
    data: { group_id: "not-a-uuid", body: "" },
  });
  expect(res.status()).toBe(400);
});

test("GET without a token is unauthorized (401)", async ({ request }) => {
  const res = await request.get("/api/notes");
  expect(res.status()).toBe(401);
});
