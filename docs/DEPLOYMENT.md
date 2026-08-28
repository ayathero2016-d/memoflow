# Production Deployment — PostgreSQL

The app is built for SQLite-first local development (`provider = "sqlite"`) and
ships with a complete, deterministic PostgreSQL path so it can run on managed
Postgres (Neon, Supabase, RDS) without code changes.

## What ships in this repo

| Piece | Location | Purpose |
| --- | --- | --- |
| Postgres schema | `prisma-postgres/schema.prisma` | Mirror of `prisma/schema.prisma` with `provider = "postgresql"`. |
| Postgres migration | `prisma-postgres/migrations/20260828000000_init/migration.sql` | Generated, versioned SQL for a fresh Postgres database. |
| Code | all queries go through Prisma | No raw SQL, so the app is provider-agnostic at runtime. |
| Seed | `prisma/seed.ts` (via `prisma db seed`) | Same demo data on either provider. |

Why a separate `prisma-postgres/` folder: Prisma derives its `migrations/`
directory from the schema file's location. Keeping the Postgres schema in its
own folder means its migrations never collide with the SQLite dev migration
(`prisma/migrations/`).

## SQLite vs PostgreSQL — what actually differs

Only two code paths care about the provider, and both are already handled:

1. **Search** (`src/lib/memo-search.ts`) — SQLite has no `mode: "insensitive"`
   on `StringFilter`, so the code branches: SQLite uses plain `contains`,
   Postgres uses `contains` + `mode: "insensitive"`.
2. **The Prisma client binary** — the generated client is bound to the provider
   in the schema used at `prisma generate` time. Provider selection therefore
   *must* line up with `DATABASE_URL`:
   - Local SQLite: `DATABASE_URL="file:./dev.db"`, client generated from
     `prisma/schema.prisma` (default).
   - Production Postgres: `DATABASE_URL="postgresql://…"`, client generated from
     `prisma-postgres/schema.prisma`.

Nothing in the domain logic (approval chains, delegations, audit, notifications)
is SQLite-specific.

## Deploy to Vercel + Neon (reference walkthrough)

### 1. Database (Neon, free tier)

1. Create a project at neon.tech, copy the connection string.
2. Apply the schema with one of:

   ```bash
   # A — from your machine, push the generated migration:
   DATABASE_URL="postgresql://<user>:<pass>@<host>/neondb?sslmode=require" \
     npx prisma migrate deploy --schema prisma-postgres/schema.prisma

   # B — or run the SQL files by hand in the Neon SQL editor:
   # prisma-postgres/migrations/20260828000000_init/migration.sql
   ```

3. Seed demo data (optional):

   ```bash
   DATABASE_URL="postgresql://<user>:<pass>@<host>/neondb?sslmode=require" \
     npx prisma db seed --schema prisma-postgres/schema.prisma
   ```

### 2. Application (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Environment variables:
   - `DATABASE_URL` — the Neon connection string (use the pooled/transaction
     one for serverless).
   - `AUTH_SECRET` — long random string (`openssl rand -base64 32`); set the
     same value for `NEXTAUTH_SECRET` if referenced anywhere.
   - `AUTH_URL` (or `NEXTAUTH_URL`) — `https://<your-app>.vercel.app`.
3. Build settings: a `vercel.json` is committed that regenerates the Prisma
   client against the Postgres schema before every build, so the provider
   always matches `DATABASE_URL`:

   ```json
   { "buildCommand": "npx prisma generate --schema prisma-postgres/schema.prisma && next build" }
   ```

   Without this step, `postinstall` would generate a SQLite client while the app
   connects to Postgres and every query would fail.
4. All data pages are `dynamic = "force-dynamic"` and rendered on demand, so no
   database access happens at build time.

### 3. Serverless uploads caveat

Attachments currently write to a local `uploads/` folder
(`src/app/api/memos/[id]/attachments/route.ts`). On Vercel's ephemeral
filesystem this does not persist across function instances or invocations.

For production uploads, swap the storage layer for a hosted object store
(S3 / Cloudflare R2 / Supabase Storage) — the schema keeps a `fileUrl` string,
so only the upload handler and the download/link handling need to change; the
data model and UI do not.

### 4. Full clean-slate provisioning script

```bash
# after the app is wired to Postgres:
npm run db:deploy:postgres   # apply production migration
npm run db:seed:postgres     # load demo orgs/users/memos
npm run build                # type-safe production build
```

## Scaling / hardening notes

- `Organization.slug` is the tenancy key; every data query is scoped by
  `organizationId` server-side (`src/lib/access.ts`), never by the client.
- Reference numbers are allocated per-tenant with a unique
  `(organizationId, referenceNumber)` constraint.
- AuditLog is append-only by convention (no update/delete endpoints exist).
- Rate limiting / antivirus scanning on uploads, and row-level PII retention
  policies, belong in the operational hardening checklist (Phase 9).