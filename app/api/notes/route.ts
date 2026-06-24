import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createUserClient } from "@/lib/supabase";

/**
 * GET /api/notes
 * Returns the notes the caller is allowed to see.
 *
 * Like the documents route, this forwards the caller's session to Supabase and
 * lets the `notes` RLS policy decide what comes back — there is NO tenant
 * filtering in application code. The database is the source of truth.
 */
export async function GET(req: NextRequest) {
  if (!hasBearerToken(req)) {
    return NextResponse.json({ error: "Missing bearer token" }, { status: 401 });
  }

  const supabase = createUserClient(req);

  const { data, error } = await supabase
    .from("notes")
    .select("id, group_id, author_id, body, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: errorStatus(error) });
  }

  return NextResponse.json({ notes: data });
}

// Only the client-supplied fields. `author_id` is set by the DB default
// (auth.uid()) and timestamps are server-owned, so they are intentionally not
// accepted from the request body.
const CreateNote = z
  .object({
    group_id: z.string().uuid(),
    body: z.string().trim().min(1).max(10_000),
  })
  .strict();

/**
 * POST /api/notes
 * Creates a note in one of the caller's groups.
 *
 * Authorization is enforced by RLS: the INSERT policy rejects writes into a
 * group the caller doesn't belong to. We validate shape here and map failures
 * to sensible status codes (400 bad input, 403 blocked by policy).
 */
export async function POST(req: NextRequest) {
  if (!hasBearerToken(req)) {
    return NextResponse.json({ error: "Missing bearer token" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateNote.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const supabase = createUserClient(req);

  const { data, error } = await supabase
    .from("notes")
    .insert(parsed.data)
    .select("id, group_id, author_id, body, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: errorStatus(error) });
  }

  return NextResponse.json({ note: data }, { status: 201 });
}

/**
 * Map a Supabase/PostgREST error to an HTTP status:
 *   - 401 when the request isn't authenticated (no/invalid JWT)
 *   - 403 when RLS blocks the row (insufficient_privilege / policy violation)
 *   - 500 otherwise
 */
function hasBearerToken(req: NextRequest): boolean {
  return /^Bearer\s+.+/i.test(req.headers.get("authorization") ?? "");
}

function errorStatus(error: { code?: string; message?: string }): number {
  const code = error.code ?? "";
  const message = error.message ?? "";

  if (code === "42501" || /row-level security/i.test(message)) return 403;
  // PostgREST returns these when the JWT is missing/invalid.
  if (code === "PGRST301" || code === "PGRST302" || /jwt/i.test(message)) return 401;
  return 500;
}
