# QA & Testing Log

Branch: `feat/foundation-cleanup`
Last updated: 2026-12-26 (IST)

---

## Completed Steps

| Step | Commit | Summary |
| --- | --- | --- |
| **1a** | `1e10ec8` | Installed dependencies, unified Supabase client setup into `src/utils/supabase/`, migrated `src/middleware.ts` → `src/proxy.ts` (Next.js 16), fixed all ESLint/TypeScript/build errors. |
| **1b** | `dd9bf3a` | Renamed `NEXT_PUBLIC_SUPABASE_ANON_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, created numbered migrations (`000001`, `000002`), added `Asia/Kolkata` date helpers/defaults, implemented strict RLS across all 18 tables, replaced `apply-schema.js` with `scripts/migrate.js`, added `scripts/test-rls.js`. |
| **1c** | `237bb68` | Added server-only admin client (`SUPABASE_SECRET_KEY`), owner-only `/signup`, `/login`, `/api/auth/logout`, single-use expiring invite API + `/invites` + `/invite/[token]`, fail-closed route protection, role-based responsive `Navbar`, and `/trainer` placeholder. |
| **Fix** | `0c833a5` | Added migration `000003_grant_service_role.sql` fixing `permission denied for table users` on owner signup (`service_role` lacked DML grants on new Supabase project) + added regression test to `scripts/test-rls.js`. |
| **Docs** | `9ac13a4` | Updated `README.md` with env vars, migrations, RLS tests, and auth/invite flows. |
| **Fix** | `dcafa83` | Added `suppressHydrationWarning` on `<body>` in `src/app/layout.tsx` to silence ColorZilla (`cz-shortcut-listen="true"`) dev-mode hydration warning. |

---

## Automated Checks

| Check | Command | Result |
| --- | --- | --- |
| ESLint | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| TypeScript | `./node_modules/.bin/tsc --noEmit` | **PASS** (0 errors) |
| Production build | `npm run build` | **PASS** (25/25 routes, `ƒ Proxy (Middleware)` active) |
| Migrations & idempotency | `DATABASE_SSL_REJECT_UNAUTHORIZED=false npm run db:migrate` | **PASS** (`000001`, `000002`, `000003` applied; re-run skips all) |
| RLS & timezone suite | `DATABASE_SSL_REJECT_UNAUTHORIZED=false npm run test:rls` | **PASS** (17 passed, 0 failed; all test data rolled back) |
| Publishable key / anon RLS | `node test-connection.js` | **PASS** (`anon` blocked by RLS on `gym_profiles`) |
| `service_role` PostgREST | Inline `@supabase/supabase-js` check | **PASS** (`SELECT` succeeded on `users`, `gym_profiles`, `gym_staff`) |
| Logged-out `/api/invites` | `curl -i -s http://localhost:3000/api/invites` | **PASS** (`HTTP/1.1 401 Unauthorized`) |

### What `npm run test:rls` Covers (17/17 Passing)
- `Asia/Kolkata` converts `2026-12-25 23:30 UTC` (`05:00 IST`) to `2026-12-26`; `public.ist_today()` matches IST date.
- `anon` (logged-out) cannot `SELECT` any of the 18 public tables or write to `plans`, `payments`, or `gym_members`.
- Cross-gym isolation: Owner A and Owner B cannot read/write/spoof each other's gyms, members, plans, payments, attendance, or invites.
- Pre-signup member flow: Owner can add a member (`user_id = NULL`), membership, payment, and attendance before signup; linking `user_id` syncs `member_user_id` automatically.
- Member isolation & read-only rules: Member A1 cannot see Member A2, pre-signup A3, or Gym B; read-only on `payments`, `memberships`, `plans`, assigned plans, and `invites`; can only mark own notifications as read (`read_at`); can write only own workout/diet/progress logs.
- Trainer isolation: Trainer A1 sees only assigned Member A1, zero rows on `payments`/`memberships`/`plans`/`invites`, cannot assign plans to unassigned Member A2, and cannot write payments.
- Role/gym immutability: No authenticated user can change their own role, insert into `users`/`gym_profiles`/`gym_staff`, move members across gyms, or link `gym_members.user_id` directly.
- `service_role` can insert into `users`, `gym_profiles`, and `gym_staff` (server-side signup flow).

---

## Manual / Browser QA Results (Steps 1a–1c)

| # | Check | Status | Notes |
| --- | --- | --- | --- |
| **1** | Logged-out route protection | **PASS** | All 9 protected routes redirect to `/login?next=...`; public Navbar shows `Log in` & `Register Gym`. `GET /api/invites` verified returning `401` via `curl`. |
| **2** | Owner signup (`/signup`) | **PASS** | Validation, no-phone signup (`QA Alpha Gym`), owner Navbar, duplicate-email error, and logged-in redirects passed. *(Initial `permission denied for table users` bug fixed in `0c833a5`.)* |
| **3** | Login & Logout (`/login`) | **PASS** | Wrong password error, login, deep-link `/invites`, logout, and browser Back check all passed. |
| **4** | Trainer invite lifecycle | **PASS** | 7-day IST expiry, raw link hidden after refresh, accept with blank phone, already-used, revoked, and invalid token messages all passed. |
| **5** | Trainer role boundaries | **PARTIAL** | Route redirects and `/workout-plans`, `/diet-plans` access passed. `GET`/`POST /api/invites` (`403`) not yet checked with a live trainer cookie. |
| **6** | Multi-gym isolation | **PASS** | Second owner (`QA Beta Gym`) saw `"No invites created yet."` on `/invites`. |
| **7** | Mobile Navbar (`≤ 900px`) | **NOT RUN** | Viewport resize was not supported by the browser agent; test manually in browser DevTools responsive mode. |
| **8** | Dev-mode `1 Issue` badge | **PASS** | Caused by ColorZilla injecting `cz-shortcut-listen="true"` on `<body>`; silenced via `suppressHydrationWarning` in `dcafa83`. |

### Remaining Small Manual Checks
1. Trainer API `403` check (replace `<TRAINER_COOKIE>` from DevTools):
   ```bash
   curl -i -s -b "cookie=<TRAINER_COOKIE>" http://localhost:3000/api/invites | head -n 1
   curl -i -s -X POST -b "cookie=<TRAINER_COOKIE>" http://localhost:3000/api/invites | head -n 1
   ```
2. Mobile Navbar check at `≤ 900px` width on `/`, `/dashboard`, and `/trainer` (open/close hamburger menu, verify links match role, test `Log out`).

---

## Known Mock / Not-Yet-Wired Items (Next Steps)

- **Step 1d (next):** Replace mock data with real Supabase queries on `/dashboard`, `/members`, `/members/new`, `/members/[id]`, `/plans`, `/attendance`, and `/member`. *(Member invites on `/invites` also depend on step 1d member creation.)*
- **Step 2:** Exercise library (`yuhonas/free-exercise-db` JSON only, no images) + `THIRD_PARTY_NOTICES.md`.
- **Step 3:** Workout templates/assignment, workout logging, history, PRs & charts (`recharts`).
- **Step 4:** Diet templates/assignment, diet & water tracking against goals.
- **Step 5:** Trainer assignment, dashboard & member progress review screens.
- **Step 6:** Renewal reminders (in-app + manual WhatsApp share link), payment ledger & attendance reports.

### Static Cleanup Notes (Optional)
- Replace nested `<Link><Button /></Link>` with styled links (`<a>` should not wrap `<button>`).
- Switch CSS `@import url(...)` for `Inter` in `src/app/globals.css` to `next/font/google`.
- Link `<label htmlFor>` to `<input id>` in `src/components/ui/Input.tsx`.
