import { auth } from "@/lib/auth";
import type { Session } from "next-auth";

/**
 * Central organization-scoping helpers.
 *
 * SECURITY RULE (non-negotiable): every database query that reads or writes
 * organizational data MUST be scoped by the current session's organizationId.
 * These helpers make the session context available and enforce auth/role
 * requirements. The actual filtering (`where: { organizationId }`) is applied
 * at each call site — see lib/audit.ts, lib/memo-scope.ts and all API routes.
 */

export async function getSession(): Promise<Session | null> {
  return auth();
}

/** Returns the authenticated session or null (never throws). */
export async function getSessionUser() {
  const session = await getSession();
  if (!session?.user?.id) return null;
  return session.user;
}

/** Returns the session's organizationId or null when unauthenticated. */
export async function getSessionOrgId(): Promise<string | null> {
  const user = await getSessionUser();
  return user?.organizationId ?? null;
}

/** Throws when the caller is not authenticated. For use in API routes/actions. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}

/** Throws unless the caller is an organization admin. */
export async function requireOrgAdmin() {
  const user = await requireUser();
  if (user.role !== "ORG_ADMIN") throw new Error("FORBIDDEN");
  return user;
}