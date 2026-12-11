# Development

## First run

```bash
npm install
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

The app runs at http://localhost:5173. `GET /healthz` answers `{"ok":true,"gpus":9}` when the local database is set up.

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with the Workers runtime and a local D1 |
| `npm test` | Vitest, once |
| `npm run typecheck` | Worker types, route types, then `tsc` |
| `npm run build` | Production build |
| `npm run db:generate` | New SQL migration in `migrations/` after a change to `app/db/schema.ts` |
| `npm run db:migrate:local` | Apply migrations to the local D1 |

## Layout

- `app/routes/`: pages and resource routes (`home.tsx`, `healthz.ts`)
- `app/components/`: landing page parts (claim form, goal preview, badge snippet, GPU icon)
- `app/lib/`: pure logic with tests next to it (`goal.ts`, `problem.ts`, `health.ts`)
- `app/db/`: Drizzle schema and client
- `migrations/`: SQL migrations from Drizzle Kit; `db/seed.sql`: catalog seed
- `prototype/`: the static landing page the app was ported from, kept for reference
- `docs/architecture.md`: the plan

## Deploying

Both databases already exist and their ids are in `wrangler.jsonc`. You need `npx wrangler login` once on a new machine.

**Production (buymeagpu.com).** Releases go straight here; there is no staging step.

1. CI green.
2. `npm run db:migrate:prod` if there is a new migration.
3. `npm run deploy`
4. Check https://buymeagpu.com/healthz

If a release breaks something, `npx wrangler rollback` returns to the previous version.

**Beta (beta.buymeagpu.com).** Optional, for trying something early. Uses its own database (still named `buymeagpu-staging`).

1. `npm run db:migrate:beta` if there is a new migration.
2. `npm run deploy:beta`
3. Check https://beta.buymeagpu.com/healthz

## Signing in locally (until Clerk)

`getSignedInPerson` returns nobody until Clerk is wired in. To try the dashboard and the profile editor with `npm run dev`, add the id of a local `users` row to `.dev.vars`:

```
DEV_SIGNED_IN_USER=user_local_tina
```

It only works in `npm run dev`: builds drop the branch that reads it, so production and beta never see it.

## Stripe (milestone 3)

Payments need two secrets. Locally they go in `.dev.vars` (git-ignored); on beta and production, set them with `npx wrangler secret put <NAME>` (add `--env beta` for beta).

| Name | Where it comes from |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe dashboard, API keys (test key locally and on beta, live key on production) |
| `STRIPE_WEBHOOK_SECRET` | The webhook endpoint you create for `/api/stripe/webhook`; choose "Connected accounts" so events from creators' accounts arrive |

Webhook events to send: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`, `charge.dispute.created`, `account.updated`.

Locally, forward events with the Stripe CLI: `stripe listen --forward-connect-to localhost:5173/api/stripe/webhook`.

Without the keys the app still runs: goal pages say they can't take payments, and the webhook answers 503.

## Prices (milestone 5)

The daily price check runs at 06:00 UTC on beta and production. It needs one secret per price source; with none it logs "no price sources configured" and leaves prices alone.

| Name | Where it comes from |
|---|---|
| `BESTBUY_API_KEY` | developer.bestbuy.com (free key) |

Best Buy needs each card's SKU in the `gpus.bestbuy_sku` column, for example:

```bash
npx wrangler d1 execute DB --remote --command "UPDATE gpus SET bestbuy_sku='<sku>' WHERE id='rtx-5090'"
```

To run the check locally: `curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=0+6+*+*+*"` while `npm run dev` is running.

