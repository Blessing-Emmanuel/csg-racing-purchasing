# CSG Racing Purchasing

The internal purchasing app for the CSG Racing Formula Student team. Department heads ask for things to be bought, each request gets Team Principal Approval and then Supervisor Approval, the supervisor orders it on the team card, and every delivery is proven with a photo. It replaces the old purchasing spreadsheet.

Main features:

- a shared to-buy wishlist that can be turned into requests
- purchase requests with items, VAT and shipping, attachments and drafts that save themselves
- the two-step approval flow, with comments and an activity timeline
- ordering, proof of delivery (a photo confirmed by someone else) and returns
- a cap that stops people submitting new requests while too many deliveries are overdue for proof
- budgets per department, sponsor money and sponsored items
- reimbursement claims for things people paid for themselves
- a calendar of order-by, needed-by and arrival dates
- an append-only audit log

## Stack

- [Next.js](https://nextjs.org) (App Router, TypeScript) and Tailwind CSS
- [Supabase](https://supabase.com): Postgres, Auth, Storage and Row Level Security
- [Resend](https://resend.com) for email
- Hosted on Cloudflare Workers through the OpenNext adapter

## Running it locally

You need Node.js 22 or later and Docker Desktop (for the local Supabase stack).

```sh
npm install
npx supabase start           # starts Postgres, Auth and Storage in Docker
cp .env.example .env.local   # then fill in the values, see below
npm run dev                  # http://localhost:3000
```

`npx supabase status -o env` prints the local URL and keys for `.env.local`:

- `API_URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `PUBLISHABLE_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SECRET_KEY` → `SUPABASE_SECRET_KEY`

Leave `RESEND_API_KEY` empty locally. Emails are then printed in the terminal running `npm run dev` instead of being sent, so you can copy invite and reset links from there.

The local database is filled with placeholder users from `supabase/seed.sql`. They all use the password `password1234`:

| Email | Role |
|---|---|
| `admin@example.test` | Electrical Head, admin |
| `principal@example.test` | Team Principal |
| `supervisor@example.test` | Supervisor |
| `mechanical@example.test` | Mechanical Head |
| `operations@example.test` | Operations Head (finance) |
| `powertrain@example.test` | Powertrain Head |

`npx supabase db reset` wipes the local database and runs the migrations and seed again.

## Checks

```sh
npm run typecheck
npm run lint
npm test            # unit tests and database tests (needs `npx supabase start`)
npm run build
```

The database tests in `tests/db` run against the local Supabase database. Each test runs inside a transaction that is rolled back, so they don't change your local data.

## Deployment

The app runs on Cloudflare Workers through the [OpenNext](https://opennext.js.org/cloudflare) adapter. `wrangler.jsonc` and `open-next.config.ts` hold the configuration.

```sh
npm run preview   # build and run the production bundle locally in Wrangler
npm run deploy    # build and deploy to Cloudflare
```

Secrets are set in Cloudflare with `npx wrangler secret put <NAME>` (`SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `CRON_SECRET`). The `NEXT_PUBLIC_*` values are built into the app, so they must be present when `npm run deploy` runs.

Two scheduled GitHub Actions workflows in `.github/workflows` look after the live project:

- **Keep alive and reminders** (daily) calls `/api/health`, so the free Supabase project doesn't pause, and `/api/cron/overdue`, which sends overdue-proof reminders.
- **Weekly database backup** dumps the database, encrypts it and keeps it as a private workflow artifact for 90 days.

## Project layout

- `src/app`: pages and server actions
- `src/lib`: shared helpers (money, dates, urgency, Supabase clients, email)
- `src/components`: shared UI
- `supabase/migrations`: the database schema, policies and functions. Never edit a migration that has been applied to the live project; add a new one.
- `supabase/seed.sql`: local test data only
- `tests`: unit and database tests

## How the rules are enforced

- Every table has Row Level Security. Signed-in members can read everything except the audit log and invites, which are admin only.
- The browser never sets a request's status. Every status change goes through a Postgres function that checks who is calling and what state the request is in.
- Every change is written to the append-only `audit_log` by database triggers. Nobody can edit or delete it, including the admin.
- Money is stored as whole pence and shown as GBP.
