# NOTES

## RLS approach

Tenant isolation for `notes` is enforced entirely in the database. The `notes`
table has RLS enabled with two policies scoped to the `authenticated` role:

- **SELECT** uses `group_id in (select group_id from memberships where user_id = auth.uid())`,
  so a caller only ever sees rows for groups they belong to.
- **INSERT** repeats that membership check in `with check` **and** additionally
  requires `author_id = auth.uid()`. To make forging authorship impossible from
  the client, `author_id` defaults to `auth.uid()` at the column level and is not
  accepted in the request body — so the database, not the app, decides who the
  author is.

The API route (`app/api/notes/route.ts`) deliberately does **no** tenant
filtering. It forwards the caller's JWT via the anon-key client (the same pattern
as `documents`) and lets RLS decide what is returned or rejected. Input is
validated with `zod` (`.strict()`, non-empty trimmed `body`, UUID `group_id`);
bad input returns `400`, an RLS-blocked write surfaces as `403`, and a missing
token returns `401`. I did **not** copy the `documents` policies, which are
intentionally `using (true)` and therefore not tenant-isolated.

## Tests

`tests/notes.test.ts` proves isolation using the provided `asUser`/`asOwner`
harness: notes are seeded for both groups as the DB owner, then a member of Acme
is shown to read and write only their own group, and to be unable to read or
insert into another group.

## Notes / future work

- `updated_at` exists but there's no UPDATE endpoint in scope, so I left out the
  `moddatetime` trigger; I'd add it when an update path lands.
- Added an index on `notes(group_id)` for the per-tenant listing.

## How I used AI

I used Claude Code (Opus) as a pair: to read the existing migration/route and
explain the multi-tenant + RLS setup, to interview me through the design
decisions (insert-policy strictness, where `author_id` comes from, error-code
mapping, test breadth), and to draft the migration, route, and test. I reviewed
every line, made the design calls myself, and verified everything by running
`db:reset` and the test suite against a local Supabase stack.
