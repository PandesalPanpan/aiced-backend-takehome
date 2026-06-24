import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { asUser, asOwner, pool, ALICE, BOB, ACME, GLOBEX } from "./helpers";

// Proves `notes` is tenant-isolated by RLS.
//
// We seed committed notes for BOTH groups as the DB owner (bypassing RLS), then
// assert that ALICE (a member of Acme only) can read/write her own group's notes
// but cannot read or insert into Globex.
describe("notes (tenant isolation)", () => {
  beforeAll(async () => {
    await asOwner("delete from notes");
    await asOwner(
      `insert into notes (group_id, author_id, body) values
         ($1, $2, 'Acme note'),
         ($3, $4, 'Globex note')`,
      [ACME, ALICE, GLOBEX, BOB],
    );
  });

  afterAll(async () => {
    await asOwner("delete from notes");
    await pool.end();
  });

  it("a member sees only their own group's notes", async () => {
    const rows = await asUser(ALICE, async (q) =>
      (await q("select group_id from notes")).rows,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.group_id === ACME)).toBe(true);
    expect(rows.some((r) => r.group_id === GLOBEX)).toBe(false);
  });

  it("a member cannot read another group's notes even when filtering for them", async () => {
    const count = await asUser(ALICE, async (q) =>
      (await q("select count(*)::int as n from notes where group_id = $1", [GLOBEX])).rows[0].n,
    );
    expect(count).toBe(0);
  });

  it("a member can insert a note into their own group", async () => {
    const row = await asUser(ALICE, async (q) =>
      (
        await q(
          "insert into notes (group_id, body) values ($1, 'mine') returning group_id, author_id",
          [ACME],
        )
      ).rows[0],
    );
    expect(row.group_id).toBe(ACME);
    expect(row.author_id).toBe(ALICE); // author_id defaulted to auth.uid()
  });

  it("a member cannot insert a note into a group they don't belong to", async () => {
    await expect(
      asUser(ALICE, async (q) =>
        q("insert into notes (group_id, body) values ($1, 'sneaky')", [GLOBEX]),
      ),
    ).rejects.toThrow();
  });
});
