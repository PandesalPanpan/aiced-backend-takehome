import { createHmac } from "node:crypto";

// Mints a Supabase-compatible HS256 JWT for the HTTP API tests, WITHOUT pulling
// in a JWT library — a JWT is just base64url(header).base64url(payload).sig.
//
// Supabase/PostgREST validates the signature against the project's JWT secret
// and reads `sub` (so auth.uid() resolves to our seeded user) and `role`.
// The seeded users are not real Auth users, so we can't "log in" for a token;
// minting one with the shared secret is the standard way to exercise RLS here.

const secret = process.env.SUPABASE_JWT_SECRET;

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function mintToken(userId: string): string {
  if (!secret) {
    throw new Error("SUPABASE_JWT_SECRET is not set — required to mint test JWTs");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: userId,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + 60 * 60, // 1 hour is plenty for a test run
  };

  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = base64url(createHmac("sha256", secret).update(signingInput).digest());
  return `${signingInput}.${signature}`;
}
