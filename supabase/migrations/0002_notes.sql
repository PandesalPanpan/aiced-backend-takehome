-- ===========================================================================
-- notes — a tenant-scoped feature table.
--
-- Unlike `documents` (which is intentionally open in this sandbox), `notes` is
-- isolated per tenant: a user may only read or create notes for groups they
-- belong to (via `memberships`). Isolation is enforced in the RLS policies
-- below — never in application code.
--
-- Re-runnable: 0001_init.sql already `drop table if exists notes cascade`.
-- ===========================================================================

create table notes (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references groups(id) on delete cascade,
  -- Defaulted from the caller's JWT so the client can't forge authorship; the
  -- INSERT policy below also asserts author_id = auth.uid().
  author_id  uuid not null references users(id) on delete cascade default auth.uid(),
  body       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Speeds up the per-tenant listing in GET /api/notes.
create index notes_group_id_idx on notes (group_id);

grant select, insert on notes to authenticated;

-- ---------------------------------------------------------------------------
-- Row-Level Security — the tenant boundary lives here.
-- ---------------------------------------------------------------------------
alter table notes enable row level security;

-- Read: only notes belonging to a group the caller is a member of.
create policy "notes are visible to group members"
  on notes for select
  to authenticated
  using (
    group_id in (
      select group_id from memberships where user_id = auth.uid()
    )
  );

-- Create: only into a group the caller belongs to, and only as themselves.
create policy "group members can add notes"
  on notes for insert
  to authenticated
  with check (
    group_id in (
      select group_id from memberships where user_id = auth.uid()
    )
    and author_id = auth.uid()
  );
