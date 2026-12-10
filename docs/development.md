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

## First staging deploy (needs your Cloudflare account)

1. Add buymeagpu.com to Cloudflare (DNS on Cloudflare) if it is not there yet.
2. `npx wrangler login`
3. `npx wrangler d1 create buymeagpu-staging` and paste the `database_id` into `env.staging` in `wrangler.jsonc`.
4. `npm run db:migrate:staging` then `npm run db:seed:staging`
5. `npm run deploy:staging`: builds with `CLOUDFLARE_ENV=staging` and deploys `buymeagpu-staging` on staging.buymeagpu.com.
6. Check https://staging.buymeagpu.com/healthz

Production follows the same steps with `buymeagpu-prod` and the top-level config, at milestone 6.
