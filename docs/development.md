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

## Deploying (production only, no staging)

First time:

1. `npx wrangler login`
2. `npx wrangler d1 create buymeagpu-prod` and paste the `database_id` into `wrangler.jsonc`.
3. `npm run db:migrate:prod` then `npm run db:seed:prod`
4. `npm run deploy`: builds and deploys the `buymeagpu` Worker on buymeagpu.com.
5. Check https://buymeagpu.com/healthz

After that, every release: CI green, `npm run db:migrate:prod` if there is a new migration, then `npm run deploy`. If a release breaks something, `npx wrangler rollback` returns to the previous version.
