import { getSessionCookie } from "better-auth/cookies";

/**
 * True only for a session the server finds in its database. getSessionCookie alone
 * checks that a cookie with the right name exists, which any client can fake, so it is
 * used here only to skip the database lookup when there is no cookie at all.
 */
export async function hasValidSession(request: Request): Promise<boolean> {
  if (!getSessionCookie(request)) return false;
  if (!process.env.DATABASE_URL) return false;
  const { auth } = await import("@/lib/auth");
  const session = await auth.api.getSession({ headers: request.headers });
  return Boolean(session?.session && session?.user);
}
