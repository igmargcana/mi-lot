# MI LOT – Digital Raffle Manager

Mobile-first web app for creating, selling, registering and verifying digital raffle tickets.
Built with Next.js 16, TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Storage, Realtime, pg_cron) and Vercel.

Languages: Papiamentu (default), Dutch, English · Currency: XCG · Time zone: America/Curacao.

> Status: **Phase 3 – Public registration link** (Phases 1–2 merged). See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for what is done and what comes next.

## Requirements

- Node.js 22 or newer, npm 10 or newer
- A Supabase project (one for development, a separate one for production)
- A Vercel account linked to this GitHub repository

## Local setup

```bash
git clone https://github.com/igmargcana/mi-lot.git
cd mi-lot
npm install
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm run dev                  # http://localhost:3000
```

### Database

All schema, security rules and functions live in `supabase/migrations` and are applied in file order.

- With the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.
- Or paste each file, in order, into the Supabase SQL editor.

`supabase/tests/core_flow.sql` is a self-contained smoke test (it rolls everything back). Run it on the
**development** database only; every row of its result should say `PASS`.

### Supabase Auth settings

In Supabase → Authentication → URL Configuration:

- **Site URL**: your production URL (or `http://localhost:3000` while developing)
- **Redirect URLs**: add `http://localhost:3000/**` and `https://*-<your-vercel-team>.vercel.app/**` and your production domain `/**`

Email links (sign-up confirmation, password reset, invitations) return to `/auth/callback`.

### First user

1. Open `/signup` and create an account, then confirm it from the email.
2. Sign in. Because no organization exists yet, you are taken to `/setup` to create one.
   The first user becomes **Super Admin**.
3. Invite staff from **Users**. If `SUPABASE_SECRET_KEY` is set, Supabase also sends the invitation email;
   otherwise ask them to sign up at `/signup` with the invited email address.

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Publishable (anon) key; all access goes through RLS |
| `SUPABASE_SECRET_KEY` | server only | Required for the public registration link `/r/<slug>`, invitation emails and later ticket rendering. Never expose. |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | server / browser | Optional Cloudflare Turnstile bot check on the public form |
| `NEXT_PUBLIC_SITE_URL` | server | Base URL used in auth emails (optional) |

Secrets are never committed: `.env*` is git-ignored except `.env.example`.

## Deployment (Vercel)

- The Vercel project `mi-lot` is connected to this repository.
- **Preview** deployments (pull requests) use the **development** Supabase project.
- **Production** (the `main` branch) must use a **separate production** Supabase project; it is configured in Phase 7.
- Set the variables above in Vercel → Project → Settings → Environment Variables for each environment.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (also type-checks) |
| `npm run lint` | ESLint |

## Project structure

```
src/
  app/(auth)/        sign in, sign up, password reset, two-step verification, first-time setup
  app/(admin)/       staff screens (dashboard, users, settings, account, …)
  app/auth/          email-link callback and sign-out routes
  components/        UI primitives and the app shell
  i18n/, messages/   next-intl config and pap / nl / en translations
  lib/               Supabase clients, session helper, formatting
  proxy.ts           session refresh and route protection (Next.js 16 "proxy", formerly middleware)
supabase/
  migrations/        schema, RLS, functions, storage policies, cron job
  tests/             SQL smoke tests
```
