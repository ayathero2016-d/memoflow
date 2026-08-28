import { Prisma } from "@prisma/client";

// SQLite (local dev) does not support the QueryMode `mode` filter; its LIKE
// matching is already case-insensitive. PostgreSQL (production) needs it.
// The cast avoids excess-property checks, which the SQLite-connected client
// does not include `mode` in for its StringFilter types.
const isPostgres = (process.env.DATABASE_URL ?? "").startsWith("postgres");

/** Case-insensitive substring search across the memo text fields. */
export function memoSearch(search: string): Prisma.MemoWhereInput {
  if (!search) return {};
  if (isPostgres) {
    return {
      OR: [
        { subject: { contains: search, mode: "insensitive" } },
        { body: { contains: search, mode: "insensitive" } },
        { referenceNumber: { contains: search, mode: "insensitive" } },
      ],
    } as unknown as Prisma.MemoWhereInput;
  }
  return {
    OR: [
      { subject: { contains: search } },
      { body: { contains: search } },
      { referenceNumber: { contains: search } },
    ],
  } as unknown as Prisma.MemoWhereInput;
}