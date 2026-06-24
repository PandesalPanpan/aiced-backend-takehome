import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { asOwner, pool, ALICE, BOB, ACME, GLOBEX } from "./helpers";
import { mintToken } from "./jwt";
import { BASE_URL } from "./setup/dev-server";

// HTTP-level coverage of /api/notes through the real Next route + Supabase RLS.
// Auth is a minted JWT (see tests/jwt.ts) so auth.uid() resolves to a seeded
// user. This is above the take-home's literal ask (the DB-layer test in
// notes.test.ts is the core deliverable) — included as an E2E signal.

const url = `${BASE_URL}/api/notes`;
const aliceAuth = () => ({ Authorization: `Bearer ${mintToken(ALICE)}`, "Content-Type": "application/json" });

describe("GET/POST /api/notes (HTTP, tenant isolation)", () => {
  beforeAll(async () => {
    await asOwner("delete from notes");
    await asOwner("insert into notes (group_id, author_id, body) values ($1, $2, 'Acme http note')", [ACME, ALICE]);
    await asOwner("insert into notes (group_id, author_id, body) values ($1, $2, 'Globex http note')", [GLOBEX, BOB]);
  });

  afterAll(async () => {
    await asOwner("delete from notes");
    await pool.end();
  });

  // ---- happy path ----------------------------------------------------------
  it("GET returns only the caller's group notes", async () => {
    const res = await fetch(url, { headers: aliceAuth() });
    expect(res.status).toBe(200);
    const { notes } = await res.json();
    expect(Array.isArray(notes)).toBe(true);
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n: { group_id: string }) => n.group_id === ACME)).toBe(true);
  });

  it("POST creates a note in the caller's group and defaults author_id", async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: aliceAuth(),
      body: JSON.stringify({ group_id: ACME, body: "via http" }),
    });
    expect(res.status).toBe(201);
    const { note } = await res.json();
    expect(note.group_id).toBe(ACME);
    expect(note.author_id).toBe(ALICE);
    expect(note.body).toBe("via http");
  });

  // ---- edge cases ----------------------------------------------------------
  it("POST into another group is blocked by RLS (403)", async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: aliceAuth(),
      body: JSON.stringify({ group_id: GLOBEX, body: "sneaky" }),
    });
    expect(res.status).toBe(403);
  });

  it("POST with empty body is rejected (400)", async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: aliceAuth(),
      body: JSON.stringify({ group_id: ACME, body: "   " }),
    });
    expect(res.status).toBe(400);
  });

  it("POST with a non-uuid group_id is rejected (400)", async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: aliceAuth(),
      body: JSON.stringify({ group_id: "not-a-uuid", body: "hi" }),
    });
    expect(res.status).toBe(400);
  });

  it("POST with a forged author_id (unknown key) is rejected (400)", async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: aliceAuth(),
      body: JSON.stringify({ group_id: ACME, body: "hi", author_id: BOB }),
    });
    expect(res.status).toBe(400);
  });

  it("GET without a token is unauthorized (401)", async () => {
    const res = await fetch(url);
    expect(res.status).toBe(401);
  });
});
