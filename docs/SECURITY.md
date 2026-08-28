# Operational Security

This memo system treats multi-tenant isolation and auditability as hard
requirements. This document (1) maps the controls that already exist in the
code, and (2) is the **go-live operational checklist** an admin/DevOps should
walk before production traffic.

## 1. Controls implemented in the codebase

| Area | Control | Where |
| --- | --- | --- |
| Authentication | NextAuth.js v5 credentials flow: org slug + email + password; bcrypt (cost 10) hashes | `src/lib/auth.ts`, `src/lib/password.ts` |
| Session cookies | httpOnly + SameSite cookies managed by NextAuth; `AUTH_SECRET` env | auth config |
| Multi-tenant isolation | Every data query scoped by session `organizationId` server-side; helpers enforce auth/role | `src/lib/access.ts` (+ every route) |
| Authorization (admin) | `requireOrgAdmin()` 403-gates all `/api/admin/*` and admin pages | `src/lib/access.ts` |
| Authorization (workflow) | Only the ACTIVE step's assignee may act — API validates assignee, memo status, and step status | `src/app/api/memos/[id]/actions/route.ts` |
| Delegation | Only an ACTIVE delegation on the assignee lets the delegate act; no self-delegation, no overlapping windows | `src/lib/delegation.ts`, `src/app/api/delegations/*` |
| Data visibility | Memo lists/detail/comments visible only to author + workflow participants | list/detail routes |
| Author-only actions | Cancel (`[id]/cancel`) required the author; draft/own-memo guard on edit path | cancel route, submit route |
| Input validation | zod schemas on every mutating endpoint (memos, users, delegations, categories, templates, actions, comments) | `src/lib/validations.ts` + routes |
| Secrets | Password reset tokens stored **SHA-256 hashed**, raw token shown once, 1 h expiry, single-use | `src/lib/password.ts` |
| Uploads | MIME + extension allow-list, 5 MB/file and 5 files/memo caps, randomized filenames, per-org folder | `src/lib/uploads.ts`, `src/lib/memo.ts` |
| Attachment safety | Served from `/public/uploads/<org>/<random>-<basename>`; no path traversal via `basename()` + character filter | uploads lib |
| Comments | Typed comments (GENERAL/APPROVAL/REJECTION/CHANGE_REQUEST); only participants may post | comments route |
| Audit | Append-only, org-scoped `AuditLog`; **no update/delete endpoint exists** | `src/lib/audit.ts`, `/api/admin/audit` |
| Password policy | Min 8 chars incl. upper, lower, digit, symbol (zod) | `validations.ts`, users route |
| Two-factor / brute force | Login rate limiting listed in checklist below (not yet shipped) | — |

## 2. Go-live operational checklist

### Environment & build
- [ ] `DATABASE_URL` points at Postgres (Neon/Supabase/RDS), `sslmode=require`.
- [ ] Generate a strong `AUTH_SECRET` (`openssl rand -base64 32`) — never the
      dev default, and **rotated** into config with a documented rotation date.
- [ ] `AUTH_URL` / `NEXTAUTH_URL` set to the canonical public URL (no trailing slash).
- [ ] Production build runs `prisma generate --schema prisma-postgres/schema.prisma`
      so the client matches Postgres (see `docs/DEPLOYMENT.md`).
- [ ] `npm audit` clean; dependency update cadence scheduled.

### Transport & headers
- [ ] TLS enforced end-to-end (Vercel/RDS handle it); HSTS header set.
- [ ] Security headers configured (belt-and-braces layer; proxy or hosting edge):
      `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
      `Referrer-Policy: no-referrer`, CSP (`default-src 'self'`).
- [ ] Session cookie: `secure` on the deployment host, `SameSite=lax`.

### Application-level hardening recommendations (next iteration)
- [ ] **Rate limit login/reset endpoints** (e.g. fixed-window per email+IP + small
      backoff per account) to blunt credential stuffing.
- [ ] **Magic-byte sniffing + ClamAV-style scan** on uploads (current check is
      extension/MIME metadata only).
- [ ] **Move uploads to S3/R2/Supabase Storage** — the local `public/uploads/`
      folder is serviceable on a long-lived Node host but does not persist on
      serverless (see `docs/DEPLOYMENT.md`).
- [ ] Optional but recommended on Postgres: enable **row-level security** on
      `Organization, Department, User, Memo,…` as a defense-in-depth DB layer —
      the app’s server-side `organizationId` scoping is the primary control.
- [ ] Add **email verification** + moderated user signup if audiences are not
      fully internal-invite.

### Ops & observability
- [ ] Automated **daily backups** of the database (Neon branch/PITR or RDS snapshots).
- [ ] Retention + access policy for `AuditLog` (append-only; forward to a
      separate log sink like S3/Splunk if long-term retention is required).
- [ ] Error monitoring (Sentry/Logflare) attached; **error pages never leak
      stack traces, SQL, or user data** (already handled by `apiError()`
      returning generic messages + logging).
- [ ] Uptime alerts on the app domain.

## 3. Threat-model notes (what the above maps to)

- **Cross-tenant data leak** → orgId scoping on every query; tenant key chosen
  server-side from the session (client can't inject `organizationId`).
- **Privilege escalation** → `ORG_ADMIN` role enforced; workflow actions check
  the *step*, not just an org membership.
- **Stolen/reforged session** → bcrypt + httpOnly cookies + `AUTH_SECRET`.
- **IDOR** (tampering with `/memos/<id>`) → participant/assignee checks return
  `403 FORBIDDEN` / 404; reference numbers are not user-controlled lookups.
- **Upload abuse (malware / disk fill)** → allow-list, size caps, randomized
  file store, per-org directories.
- **Insider tampering** → append-only audit log; approvals recorded with
  actor, timestamp, step, and comment.