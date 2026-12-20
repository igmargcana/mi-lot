# Development log

## Phase 0 – Architecture (approved 2026-12-20)

Blueprint document: https://claude.ai/artifact/3kfYes4xyHDAayYkw7EnPP

## Phase 1 – Foundation (in progress, 2026-12-20)

### Completed

- Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, shadcn-style UI primitives (Radix), lucide icons.
- Brand theme (navy, gold, white, emerald) with light and dark mode.
- Languages: Papiamentu (default), Dutch, English via next-intl; switcher in every screen; choice saved to the profile.
- Supabase development project `mi-lot-dev` (us-east-1) with migrations:
  - `0001 schema` – all 18 tables, enums, constraints, indexes, `updated_at` triggers.
    Sparse tickets: one row per taken/blocked number; `number_label` is generated with leading zeros.
    Partial unique index `(campaign_id, number)` for live statuses is the duplicate guard.
  - `0002 auth_rls` – role helpers, new-user trigger (profile + invitation acceptance), append-only audit log,
    row audit triggers on configuration tables, RLS on every table, column-level update grants.
  - `0003 functions` – bootstrap, invitations, campaign status with permit gate, `register_tickets` (atomic),
    payments (record, review, void/refund), reservation expiry/extension, cancel, block/unblock,
    `campaign_stats`, `campaign_daily`, `verify_ticket`.
  - `0004 storage_cron` – 4 storage buckets with org-scoped policies; pg_cron job releasing expired reservations every minute.
  - `0005 fix_audit_trigger`, `0006 setup_state`.
- Auth: sign in, sign up, password recovery, email-link callback, sign out, optional TOTP two-step verification,
  organization setting to require it for administrators.
- First-time setup creates the organization and makes the first user Super Admin, with default payment methods,
  settings and WhatsApp message templates in all three languages.
- Roles: Super Admin, Administrator, Sales Agent, Viewer – enforced in RLS and database functions, and in the UI.
- Screens: Dashboard (11 KPI cards, progress bar, daily registrations, revenue and payment-status charts,
  recent registrations and payments, reservations expiring in 24 h – all from live data), Users (invite, change role,
  deactivate, revoke invitations), Settings (organization, reservation default, retention, phone masking,
  MFA requirement, payment methods), My account (profile, language, password, two-step verification).
- Navigation shows all 12 sections; sections of later phases are visibly disabled with their phase number
  (no fake buttons). Mobile bottom navigation.
- PWA manifest and icons (install prompt and service worker come in Phase 7).
- Security headers (nosniff, frame deny, referrer policy, permissions policy).

### Pending in Phase 1

- Run `supabase/tests/core_flow.sql` on the dev database (waiting for approval of the Supabase prompt).
- Supabase Auth URL configuration for the Vercel preview domain (see README).
- `SUPABASE_SECRET_KEY` in Vercel (only needed for invitation emails in Phase 1).

### Decisions taken with defaults (from the blueprint's open questions)

- Single organization to start, multi-tenant tables kept.
- Partly paid registrations never auto-expire.
- Sales agents may record payments up to the outstanding amount without approval.
- Locale is stored in a cookie and the user profile rather than in the URL (simpler staff URLs).
  Public campaign pages (Phase 3) will accept `?lang=`.
- Cache Components is turned off: every staff page is per-user and must always be fresh.

### Known issues

- Papiamentu UI texts are drafts and need review by a native speaker.
- Supabase free plan pauses projects after a week of inactivity.

### Test results

- `npm run build`: passes (TypeScript strict, 17 routes).
- `npm run lint`: passes.
- Route smoke test on a production build: `/` and `/dashboard` redirect to `/login` when signed out;
  `/login`, `/signup`, `/forgot-password`, `/manifest.webmanifest` return 200; login heading renders in pap, nl and en.
- Database smoke test: pending (see above).
