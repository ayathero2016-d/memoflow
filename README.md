# MemoFlow — Multi-Tenant Inter-Office Memo Management System

A production-minded inter-office memo (IOM) management platform with a
departmental **approval-chain workflow**, built for the CSE226 project.

Each organization gets its own isolated workspace: memos, departments, users,
memo categories, approval-workflow templates, delegations of authority, a
notification center, and an immutable audit log — all scoped server-side by
tenant.

## Features

- **Auth & accounts** — self-service organization registration, org-slug +
  email/password sign in, admin/regular roles, password reset with hashed
  single-use tokens, per-org user management.
- **Memo lifecycle** — draft → submit → approval chain (dept head → finance →
  director → CEO) → approved / rejected / changes-requested / cancelled.
- **Approval workflow engine** — ordered positions resolved to users by
  designation at submit time; each step snapshots its assignee and position;
  version history on every edit; resubmit after changes are requested.
- **Action center** — approve / reject / request changes / comment on memos;
  notifications for `action needed`, `approved`, `rejected`, `changes
  requested`, `new comment`, `resubmitted`, `workflow completed`.
- **Memo lists & search** — Needs your action / All / My / Completed views,
  debounced full-text-ish search, filters by status/category/department,
  pagination.
- **Delegation of authority** — assignees can delegate an active step to
  another user for a date window; delegates act and are notified.
- **Attachments** — MIME/extension allow-list, size caps, randomized per-org
  file store.
- **Admin console** — departments, users, categories, workflow templates
  (chain designer), full audit-log browser.
- **Multi-tenant by design** — every query is scoped by the session's
  organization; two seeded orgs prove isolation.
- **Audit trail** — append-only, org-scoped events for login, submissions,
  approvals, rejections, delegations, and admin changes.

## Tech stack

- **Next.js 16** (App Router, Turbopack, React 19) + TypeScript
- **Prisma ORM** 6 — SQLite for zero-setup local dev, Postgres for production
- **NextAuth.js v5** (credentials, bcrypt password hashing)
- **Tailwind CSS v4** + shadcn/ui-style components, Radix primitives
- **Zod** schemas on every mutation, **date-fns**, **Sonner** toasts

## Quickstart

```bash
npm install
npm run db:push        # or: npx prisma migrate dev
npm run db:seed        # demo orgs, users, memos
npm run dev            # http://localhost:3000
```

> Requires Node 20+. The dev database is a local SQLite file — no services.

## Demo accounts

| Org | Email | Password | Role |
| --- | --- | --- | --- |
| Acme (`acme`) | `admin@acme.com` | `Admin@123` | Org admin |
| Acme | `arif@acme.com` | `Member@123` | Author (Engineering) |
| Acme | `bob@acme.com` | `Member@123` | Dept Head step |
| Acme | `carol@acme.com` | `Member@123` | Finance step |
| Acme | `david@acme.com` | `Member@123` | Director step |
| Acme | `eva@acme.com` | `Member@123` | CEO step |
| GlobalTech (`globaltech`) | `admin@globaltech.com` | `Admin@123` | Org admin (isolation demo) |

Try it: sign in as `bob@acme.com`, open **Inbox** → `Needs your action`,
approve a memo and watch the chain advance to Carol.

## Scripts

```bash
npm run dev              # next dev (Turbopack)
npm run build            # production build
npm run lint             # eslint
npm run typecheck        # tsc --noEmit
npm run db:migrate       # prisma migrate dev
npm run db:seed          # load demo data
npm run db:studio        # prisma studio
npm run db:deploy:postgres   # apply Postgres migration (production)
npm run db:seed:postgres     # seed Postgres
```

## Project structure

```
src/
  app/(dashboard)/         # shell: dashboard, memos, notifications, delegations, admin
  app/api/                 # route handlers (all server-enforced authz)
  components/              # UI + feature components (memos, notifications, delegation, admin)
  lib/                     # auth, access scoping, audit, delegation, search, uploads, validations
prisma/                    # SQLite schema + seed
prisma-postgres/           # Postgres schema + generated migration
docs/                      # DEPLOYMENT.md, SECURITY.md
```

## Documentation

- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — move to managed Postgres and go live.
- [`docs/SECURITY.md`](docs/SECURITY.md) — implemented controls + go-live checklist.

## License

Project work — not licensed for public redistribution.
