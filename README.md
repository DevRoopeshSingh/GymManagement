# Gym Management & Member Fitness Platform

A multi-tenant gym management and fitness tracking platform for **gym owners**, **trainers**, and **members**, built with Next.js 16 (App Router) and Supabase.

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, `src/proxy.ts`)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: Vanilla CSS with CSS Modules (dark mode ready)
- **Database & Auth**: [Supabase](https://supabase.com/) (PostgreSQL, Row Level Security, `@supabase/ssr`)
- **Icons**: [Lucide React](https://lucide.dev/)

## Current Status (Branch: `feat/foundation-cleanup`)

### Completed & Live
- **Database & Multi-Tenant Security**
  - Numbered SQL migrations under `supabase/migrations/` (tracked in `public.schema_migrations`).
  - Strict Row Level Security across all 18 tables — `anon` has zero access, gyms are isolated from each other, members are read-only on payments/memberships/plans/assigned plans (and can only mark own notifications as read), trainers see only assigned members with zero billing/revenue access, and no user can change their own role or gym.
  - Pre-signup member support (`gym_members.user_
  id` nullable until invite acceptance).
  - Explicit `Asia/Kolkata` timezone helpers (`public.ist_today()`, `public.to_ist_date()`) for attendance, logs, and default dates.
  - Automated two-gym RLS & timezone test suite (`npm run test:rls`, runs as `anon`, `authenticated`, and `service_role`, rolling back all test data).
- **Auth, Invites & Route Protection**
  - Public `/signup` creates **only** a new gym and its owner account (email + password, optional phone).
  - `/login` and `/api/auth/logout` with role routing strictly from `public.users` (never `user_metadata`).
  - Owner-only `/invites` page and API to generate, copy, and revoke single-use expiring invite links (SHA-256 token hash stored; default 7-day expiry in IST) for **trainers** or existing unlinked **member** records.
  - `/invite/[token]` page to preview and accept an invite; role and gym come strictly from the server-verified invite record.
  - Fail-closed route protection in `src/proxy.ts` + `src/utils/supabase/middleware.ts` (blocks protected routes if env keys are missing, redirects unauthenticated users to `/login?next=...`, enforces role boundaries).
  - Role-based responsive `Navbar` with mobile drawer, role badge, and logout button.
  - Protected `/trainer` landing placeholder.

### Next Up (Still Mock UI Pending Wiring)
- **Step 1d:** Real Supabase data for `/dashboard`, `/members`, `/members/new`, `/members/[id]`, `/plans`, `/attendance`, and `/member`.
- **Step 2:** Exercise library (muscle & equipment search, text + tags only).
- **Step 3:** Workout templates/assignment, workout logging, history, PRs & charts (`recharts`).
- **Step 4:** Diet templates/assignment, diet & water tracking against goals.
- **Step 5:** Trainer assignment, dashboard & member progress review screens.
- **Step 6:** Renewal reminders (in-app + manual WhatsApp share link), payment ledger & attendance reports.

## Getting Started

### Prerequisites
- Node.js 18+ and npm
- A **development** [Supabase](https://supabase.com/) project (never run dev tests against production)

### Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure `.env.local`:**
   Create `.env.local` in the project root (gitignored — never commit it):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-dev-project-id>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
   DATABASE_URL=postgresql://postgres.<your-dev-project-id>:<your-db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   SUPABASE_SECRET_KEY=<your-server-only-secret-key>
   ```
   - `SUPABASE_SECRET_KEY` is **server-only** (used by owner signup and invite acceptance routes). Never prefix it with `NEXT_PUBLIC_`.
   - Find `DATABASE_URL` under Supabase Dashboard → **Connect → Session/Transaction pooler** (URL-encode special characters in the password and do not wrap it in `< >`).

3. **Run database migrations:**
   ```bash
   npm run db:migrate
   ```
   If your Node environment does not trust the Supabase pooler certificate chain, pass `DATABASE_SSL_REJECT_UNAUTHORIZED=false`:
   ```bash
   DATABASE_SSL_REJECT_UNAUTHORIZED=false npm run db:migrate
   ```
   *(Safe to re-run — already applied migrations are skipped.)*

4. **Verify connection and RLS policies:**
   ```bash
   node test-connection.js
   DATABASE_SSL_REJECT_UNAUTHORIZED=false npm run test:rls
   ```

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Useful Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Run TypeScript type check |
| `npm run build` | Production build |
| `npm run db:migrate` | Apply pending SQL migrations in `supabase/migrations/` |
| `npm run test:rls` | Run two-gym RLS, privilege, and `Asia/Kolkata` tests (rolls back all test data) |
| `node test-connection.js` | Verify publishable key connects and `anon` is blocked by RLS |

## Current Auth & Invite Flow

1. Visit `/signup` to register a new **gym** and its **owner** account (redirects to `/dashboard`).
2. Visit `/invites` as the owner to generate a single-use expiring invite link for a **trainer** (or an unlinked **member** record once step 1d adds member creation).
3. Open the invite link in a private/incognito window to set a password and join the gym (redirects to `/trainer` or `/member`).
4. Sign in anytime at `/login` using email and password — routing is determined from `public.users.role`.

## Architecture Notes

- **Supabase clients:** Single `@supabase/ssr` setup in `src/utils/supabase/` (`env.ts`, `client.ts`, `server.ts`, `middleware.ts`, `auth.ts`, plus server-only `admin.ts`).
- **Migrations:**
  - `20261225000001_initial_schema.sql` — baseline schema from original `schema.sql`.
  - `20261225000002_multi_tenant_rls_and_ist.sql` — `gym_staff`, `gym_members`, `trainer_assignments`, `invites`, assigned plan tables, `Asia/Kolkata` defaults, triggers, and strict RLS.
  - `20261225000003_grant_service_role.sql` — explicit DML grants on `public` tables for `service_role`.
- **Time zone:** Database "today" defaults and invite/UI timestamps use `Asia/Kolkata` (IST), not UTC.

## License

MIT License
