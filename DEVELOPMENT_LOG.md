# Development log

## Phase 0 – Architecture (approved 2026-12-20)

Blueprint document: https://claude.ai/artifact/3kfYes4xyHDAayYkw7EnPP

## Languages: Papiamentu and Spanish only (2026-12-20)

IGC asked for Papiamentu and Spanish only. Dutch and English were removed from the app (switcher, forms,
campaign texts, payment-method names) and Spanish (`es`) was added everywhere, including WhatsApp templates.
Migration `20261221000100_spanish.sql` allows `es` in the database and adds Spanish defaults; `nl`/`en` stay
valid in the database so old rows keep working, and saved campaign texts fall back to Papiamentu.
Dutch and English message files are in git history if they are ever needed again.

Campaign description, prize name and prize description now also have an optional Spanish version
(`campaigns.translations`, migration `20261221000200_campaign_translations.sql`); the public pages show it to
Spanish visitors and fall back to the Papiamentu text.

## Phase 3 – Public registration link (merged, PR #3, live 2026-12-20)

What was built:
- Public campaign page `/r/<slug>` (no sign-in): prize, price, available count, draw and closing date, payment
  instructions, terms, eligibility and privacy. Shows a clear notice when registration is not open yet, closed or sold out.
- Public number picker: pages of 100 numbers, jump to a number, lucky pick, live updates through Supabase Realtime
  Broadcast (`campaign-numbers:<campaign id>`, only number + free/reserved/taken; no customer data).
- Public registration form: name, WhatsApp phone, optional email, payment method, consent checkboxes,
  "I am registering for someone else" (participant + submitter name/phone, stored in `registrations.submitted_by`).
  Uses the same atomic `register_tickets()` RPC (source `public`), so double sales stay impossible.
- Confirmation page `/r/<slug>/done/<reference>?k=<token>`: reference, numbers, amounts, reservation expiry, payment
  instructions, WhatsApp link to the organizer, share/copy campaign link, optional payment-proof upload.
  The token is random; only its SHA-256 hash is stored (`registrations.access_token_hash`). Page is noindex/no-referrer.
- Payment proofs go to the private `payment-proofs` bucket and are recorded as `pending_review`; they never count as
  paid until an admin approves them. Admins approve/reject on the registration page and can open the proof (10-minute signed URL).
- Campaign tab "Public link": URL, copy link, copy ready-made message, WhatsApp share, QR code (SVG) and PNG download.
- `?lang=pap|nl|en` on any URL sets the language cookie.

Abuse protection: honeypot field, optional Cloudflare Turnstile, DB rate limit of 8 public registrations per
15 minutes per keyed IP hash (trigger `registrations_rate_limit`, error `RATE_LIMITED`). The raw IP is never stored.

Database: migration `20261220000900_public.sql` (applied to dev).

Needs: `SUPABASE_SECRET_KEY` in Vercel (server only). Without it the public page shows "not switched on yet".

## Phase 2 – Raffle management (merged, PR #2, 2026-12-20)

### Completed

- Migration `0007 phase2`:
  - Campaign guard trigger: new campaigns always start as Draft without a permit and record their creator;
    the number length cannot change once numbers exist; the range cannot shrink past live numbers;
    campaigns with registrations cannot be deleted.
  - `set_campaign_status` now only allows real transitions (Draft→Active/Cancelled, Active↔Paused, →Closed,
    Closed→Completed or reopened) and writes an audit entry.
  - `register_tickets` gained `p_reserve_minutes` so staff can hold numbers as a timed reservation.
  - `lucky_pick` (random free numbers; full list for small ranges, sampling for 7-digit ranges).
  - `search_customers` (runs as the caller under RLS): name, email, phone digits or exact ticket number,
    plus campaign, payment status and date filters, with totals per customer.
- Migration `0008 hardening`: fixed search_path on three trigger functions; trigger functions are no longer callable through the API.
- Campaigns: card list with status filter, sales progress and availability; 5-step wizard (Basics, Prize with photo upload,
  Numbers, Dates and contact, Payment and terms with texts in PAP/NL/EN); edit; overview with stats, details and texts;
  status actions with confirmation; activation requires the permit reference and an explicit confirmation;
  delete for empty drafts. Tabs for Public link (phase 3), Template (phase 4) and Results (phase 6) are visibly disabled.
- Ticket Numbers: pages of 100 numbers in the five colors (gray available, yellow reserved, orange registered unpaid,
  green paid, red blocked), live updates through Supabase Realtime, jump to any number, range selector, status filters
  that list only reserved/registered/paid/blocked numbers, multi-select toolbar (Register, Reserve, Block, Release),
  Lucky pick, side panel per number with customer, amounts, expiry and links.
- Quick Registration: number chips with instant availability check, Lucky pick, phone lookup that fills in an existing
  customer (+599 default), customer language and WhatsApp consent, payment method, amount received now (full or partial),
  reference, notes, or hold as a reservation. Result panel with a ticket summary and the organization's WhatsApp
  message in the customer's language: Open WhatsApp (wa.me), Share, Copy.
- Registration page: numbers with status, amounts, reservation state, payment history, record payment (amount, method,
  date in Curaçao time, reference), extend reservation, cancel with reason (only without payments), WhatsApp message.
- Customers: search by name, phone, email or ticket number with campaign, payment status and date filters, paginated;
  profile with totals, registration history, editable details and consent (consent time is kept, cleared on withdrawal).
- Dashboard buttons for Quick Registration and Create Campaign now work; the selected campaign is remembered across screens.

### Pending in Phase 2

- End-to-end click test on the Vercel preview with a real account (the build container cannot reach Supabase directly).
- Re-run `supabase/tests/core_flow.sql` after migration 0008 (needs approval of the Supabase prompt).

### Notes for later phases

- Raw verification tokens are only returned when tickets are created. Phase 4 will issue a fresh token when it renders a
  ticket image (the stored hash is replaced), so QR codes always match the latest image.
- Payment void, refund and proof review screens are part of Phase 6 (Payments); the database functions already exist.

### Test results

- `npx tsc --noEmit`: passes. `npm run lint`: passes. `npm run build`: passes (22 routes).
- Database smoke test with Phase 2 checks: 35 of 35 pass (before migration 0008; rolled back).
- Signed-out smoke test on a production build: all new routes redirect to `/login?next=…`.

## Phase 1 – Foundation (approved and merged 2026-12-20)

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
- Database smoke test `supabase/tests/core_flow.sql`: 21 of 21 checks pass (2026-12-20), rolled back, no data left behind.
