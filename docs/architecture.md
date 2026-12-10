# Buy me a GPU: architecture

Status: draft, 2026-12-10
Domain: buymeagpu.com

## 1. What we are building

Buy me a GPU lets anyone set a real graphics card as a funding goal and share one page. Anyone can chip in: friends, followers or strangers. Every contribution goes straight to the creator's own Stripe account. When the goal is funded, the creator buys the card.

Who creates goals: students, researchers, open-source maintainers, indie developers, anyone who needs a GPU.

### In scope for the first release

- Landing page (the current design in `index.html` of the prototype).
- Sign in with GitHub, claim a handle: `buymeagpu.com/<handle>`.
- Pick one card from a curated catalog as the goal.
- Public goal page: the card, today's price, progress, a chip-in box with $5 / $25 / $100 / custom and "what it covers".
- Stripe Connect onboarding for the creator; Stripe Checkout for supporters.
- A README badge (`/badge/<handle>.svg`) and a share image for each goal page.
- A daily price check for every card in the catalog.

### Not in the first release

- Monthly support, multiple goals per person, a public wall of supporters, comments.
- Holding money until a goal is reached (escrow). We never hold money.
- Platform fees (pricing is undecided; see section 12).
- Email or Google sign-in (GitHub first; email follows for people without GitHub).

## 2. Stack

| Concern | Choice |
|---|---|
| Language | TypeScript, `strict`, no `any` |
| Framework | React Router v7, framework mode, server rendering |
| Runtime and hosting | Cloudflare Workers (one Worker serves pages, API routes, webhooks and the cron) |
| Static assets | Workers static assets |
| Database | Cloudflare D1 (SQLite) with Drizzle ORM and Drizzle Kit migrations |
| Cache | Workers Cache API for badges and share images; KV only if we need it later |
| Auth | Better Auth with the GitHub provider, sessions stored in D1 through Drizzle |
| Payments | Stripe Connect (Express accounts) + Stripe Checkout, direct charges |
| Scheduled jobs | Workers Cron Triggers |
| Validation | Zod for every request body, query, env var, webhook payload and external API response |
| Errors | RFC 7807 Problem Details (`application/problem+json`) |
| Share images | Generated at the edge (Satori to SVG, then rendered to PNG), cached |
| Styling | Plain CSS carried over from the prototype; Outfit and JetBrains Mono |
| Tests | Vitest with `@cloudflare/vitest-pool-workers`; Playwright for end-to-end |
| Monitoring | Workers Logs; Sentry once there is traffic |

Why React Router on Workers: it is supported on Workers by Cloudflare's own Vite plugin, renders goal pages on the server (needed for search and link previews), and keeps pages, API routes and loaders in one codebase.

## 3. System overview

```mermaid
flowchart LR
  V[Visitor or supporter] -->|HTTPS| W[Cloudflare Worker<br/>React Router app]
  C[Creator] -->|HTTPS| W
  W --> D[(D1 database)]
  W --> CA[(Edge cache)]
  W -->|OAuth| GH[GitHub]
  W -->|Connect onboarding,<br/>Checkout sessions| S[Stripe]
  S -->|Webhooks| W
  CR[Cron trigger, daily] --> W
  W -->|Price lookups| R[Retailer price sources]
  S -->|Payouts| B[Creator's bank]
```

One Worker, three entry points:

1. `fetch`: pages, API routes, the badge, share images, the Stripe webhook.
2. `scheduled`: the daily price check.
3. Static assets: CSS, fonts, icons, images.

## 4. Routes

| Path | Kind | What it does |
|---|---|---|
| `/` | page, prerendered | Landing page |
| `/start` | page | Sign in with GitHub, then claim a handle (`?handle=` prefills it) |
| `/dashboard` | page, signed in | Pick or change the goal card, connect Stripe, copy the badge |
| `/dashboard/stripe/return` | page, signed in | Back from Stripe onboarding; refreshes account status |
| `/catalog` | page | All cards with today's price |
| `/:handle` | page, server-rendered | Public goal page with the chip-in box |
| `/:handle/thanks` | page | After a successful Checkout |
| `/badge/:handle.svg` | resource | README badge: card and percent funded |
| `/og/:handle.png` | resource | Share image for the goal page |
| `/api/checkout` | POST | Creates a Stripe Checkout session on the creator's account |
| `/api/stripe/webhook` | POST | Receives Stripe events (signature checked) |
| `/api/auth/*` | Better Auth | GitHub OAuth callback, sessions, sign-out |

Reserved handles: `start`, `dashboard`, `catalog`, `badge`, `og`, `api`, `about`, `privacy`, `terms`, `admin`, `help`, plus a list of brand and abuse words. Handles are 3 to 30 characters of `a-z`, `0-9`, `-` and `_`, stored lowercase.

## 5. Data model (D1, Drizzle)

Money is stored as integer cents in USD. Times are Unix milliseconds.

```
users
  id                 text pk
  github_id          text unique
  github_login       text
  name               text
  avatar_url         text
  created_at         integer

profiles
  user_id            text pk -> users.id
  handle             text unique          -- lowercase
  bio                text                 -- short, optional
  stripe_account_id  text unique null     -- acct_...
  stripe_charges_enabled integer          -- 0/1, from account.updated
  country            text                 -- ISO 3166-1 alpha-2; must be in SUPPORTED_COUNTRIES to take payments
  created_at         integer

gpus                                       -- the curated catalog
  id                 text pk              -- e.g. "rtx-5090"
  maker              text                 -- NVIDIA, AMD, Intel
  name               text                 -- "GeForce RTX 5090"
  vram_gb            integer
  list_price_cents   integer
  current_price_cents integer
  price_source       text                 -- which retailer or "list"
  price_checked_at   integer
  active             integer              -- 0/1

price_checks                               -- history, one row per check
  id                 integer pk
  gpu_id             text -> gpus.id
  price_cents        integer
  source             text
  checked_at         integer

goals                                      -- one active goal per user in v1
  id                 text pk
  user_id            text -> users.id
  gpu_id             text -> gpus.id
  target_cents       integer              -- copied from the price when set; see 7.3
  raised_cents       integer              -- sum of succeeded contributions
  status             text                 -- active | funded | closed
  created_at         integer
  funded_at          integer null

contributions
  id                 text pk
  goal_id            text -> goals.id
  amount_cents       integer
  currency           text                 -- "usd"
  supporter_name     text null            -- what the supporter typed
  note               text null            -- up to 280 chars
  stripe_checkout_session_id text unique
  stripe_payment_intent_id   text unique null
  status             text                 -- pending | succeeded | refunded | disputed
  created_at         integer

webhook_events                             -- makes webhook handling idempotent
  id                 text pk              -- Stripe event id
  type               text
  received_at        integer
```

Better Auth adds its own `session`, `account` and `verification` tables through its Drizzle adapter.

## 6. Key flows

### 6.1 Claim a handle and connect Stripe

1. Visitor types a handle in the hero and presses "Start my GPU goal": `/start?handle=x`.
2. Sign in with GitHub (Better Auth). New user rows are created.
3. Handle is checked (format, reserved words, unique) and saved to `profiles`.
4. Creator picks a card in the dashboard: a `goals` row is created.
5. "Connect Stripe" creates an Express account (`accounts.create`), then an Account Link; the creator finishes onboarding on Stripe.
6. Stripe sends `account.updated`; we store `charges_enabled`. The goal page only shows the chip-in button when it is true.

### 6.2 Chip in

```mermaid
sequenceDiagram
  participant S as Supporter
  participant W as Worker
  participant St as Stripe
  S->>W: POST /api/checkout {handle, amount, name, note}
  W->>W: Zod check, goal active, charges enabled, amount 1..10,000 USD
  W->>St: Create Checkout Session on the creator's account (direct charge)
  W->>W: Insert contribution (pending)
  W-->>S: 303 to Stripe Checkout
  S->>St: Pays
  St-->>S: Redirect to /:handle/thanks
  St->>W: checkout.session.completed (webhook)
  W->>W: Verify signature, skip if event seen, mark succeeded, add to raised_cents
```

- **Direct charges**: the Checkout Session is created with the `Stripe-Account` header set to the creator's account. The payment belongs to the creator from the start, so Buy me a GPU never holds it. The creator's account pays Stripe's processing fee.
- **No platform fee in v1.** If pricing changes later, Connect's `application_fee_amount` adds one without changing this flow.
- The thanks page reads the session but never marks money as received; only the webhook does.

### 6.3 Refunds and disputes

- `charge.refunded` and `charge.dispute.created` move the contribution to `refunded` or `disputed` and subtract it from `raised_cents`.
- The creator handles refunds and disputes in their own Stripe dashboard, since the charge is theirs.

## 7. Catalog and prices

### 7.1 The catalog

A hand-curated list of 20 to 30 cards, seeded through a Drizzle seed file and edited by an admin route later. Each card has a list price.

### 7.2 The daily check

A cron trigger runs once a day (for example 06:00 UTC):

1. For each active card, ask each configured price source for its price.
2. Validate every response with Zod; ignore and log a source that fails.
3. Write a `price_checks` row and update `gpus.current_price_cents`, `price_source` and `price_checked_at`.
4. If no source answers for a card, keep the last price and its date. The page always shows "price checked on <date>".

Price sources are behind one interface (`PriceSource.getPrice(gpu): Promise<PriceResult | null>`), so retailers can be added one at a time. Possible sources: retailer product APIs we get access to, and affiliate APIs that open after sales. No scraping.

### 7.3 Goal amount when the price changes

Decision needed (section 12). The proposed default: the goal follows `current_price_cents`, so the progress bar and "what it covers" always use today's price, and the dashboard shows the price history.

## 8. Badge and share images

- `/badge/<handle>.svg`: a small SVG with the card name and percent funded. Response headers: `Content-Type: image/svg+xml`, `Cache-Control: public, max-age=300`. Cached in the Workers Cache API; the cache entry is dropped when a contribution succeeds.
- `/og/<handle>.png`: 1200x630, the card, the progress bar and the handle. Cached the same way. The landing page uses the static `share.jpg`.

## 9. Security and abuse

- All input checked with Zod; errors returned as RFC 7807 Problem Details.
- Stripe webhooks: verify the signature with the webhook secret; store event ids in `webhook_events` to handle each event once.
- Sessions: Better Auth cookies, `HttpOnly`, `Secure`, `SameSite=Lax`; mutating routes check the session and a CSRF token.
- Rate limits on `/api/checkout` and handle claiming (Workers rate limiting binding).
- Supporter notes: length limit, plain text only, escaped on output.
- Handles: reserved list, a blocklist, and a report link on every goal page.
- Secrets (Stripe keys, webhook secret, GitHub client secret, auth secret) in Workers secrets, never in the repo. Env vars parsed with Zod at startup.
- No card data touches our servers: Stripe Checkout collects it.

## 10. Environments and delivery

There is no staging step (decided 2026-12-11): releases go from local straight to production. A beta site exists alongside it for trying things early; it is not a gate before production.

| Environment | Domain | Stripe | D1 |
|---|---|---|---|
| Local | `localhost` via `npm run dev` | test mode | local D1 |
| Beta | `beta.buymeagpu.com` (Worker `buymeagpu-beta`) | test mode | `buymeagpu-staging` (the old name; D1 can't be renamed) |
| Production | `buymeagpu.com` (Worker `buymeagpu`) | live mode | `buymeagpu-prod` |

- DNS for buymeagpu.com on Cloudflare; the Worker bound to the apex and `www` (redirect `www` to the apex).
- GitHub Actions: typecheck, lint, Vitest, Drizzle migration check, Playwright against a local build, then `wrangler deploy` to production.
- Migrations: Drizzle Kit generates SQL; `wrangler d1 migrations apply --remote` runs it on production before the deploy. Migrations must be backward compatible with the code still running, since nothing stands between a release and production.
- The safety net is: CI must pass, Playwright runs every key flow against a local build, and Workers versions let us roll back (`wrangler rollback`).
- Branches: work on `milestone/<slug>` or `task/<slug>`; never commit to `main` directly.

## 11. Testing

- Unit and route tests in the Workers runtime with `@cloudflare/vitest-pool-workers` and a test D1.
- Stripe: unit tests use recorded fixtures for webhook payloads; the Stripe CLI forwards real test-mode events to local. Production only ever uses live mode.
- Playwright end-to-end: claim a handle, connect a test Stripe account, chip in with a test card, see the progress bar move.
- Tests are written before the code they cover.

## 12. Open decisions

1. **Countries: decided 2026-12-10.** v1 accepts creators only from countries where Stripe offers Connect Express accounts with direct charges. Other countries, India first, come later (section 14).
2. **Currency.** USD only for v1, or the creator's local currency?
3. **Goal amount when prices move.** Follow today's price (proposed), or lock the price when the goal is set?
4. **When a goal is funded.** Stop taking money, or keep it open for the next card?
5. **Pricing.** Free with no platform fee (current copy), a small platform fee, or retailer referral income.
6. **Proof of purchase.** Ask funded creators to post a receipt or photo, and show a badge on their page?
7. **Sign-in without GitHub.** When to add email sign-in for students and others without GitHub.

## 13. Milestones

1. **Skeleton**: React Router app on Workers, D1 + Drizzle, landing page ported, deploy to production.
2. **Accounts**: GitHub sign-in, handle claiming, dashboard, catalog seed.
3. **Payments**: Stripe Connect onboarding, Checkout, webhooks, progress on the goal page.
4. **Sharing**: badge, share images, README snippets.
5. **Prices**: cron, first price source, price history.
6. **Launch**: abuse controls, privacy and terms pages, production Stripe, buymeagpu.com live.

## 14. Countries

**Rule for v1:** a creator can start a goal only if their country is one where Stripe offers Connect Express accounts and direct charges. Supporters can pay from anywhere Stripe Checkout accepts cards.

**How the app applies it:**

- A `SUPPORTED_COUNTRIES` list (ISO 3166-1 alpha-2 codes) lives in config, built from Stripe's Connect country list and checked against it before launch and whenever Stripe updates it.
- On the dashboard, the creator picks their country before "Connect Stripe". The Express account is created with that country.
- A country not on the list sees a plain message ("Buy me a GPU isn't available in your country yet") and can leave an email to hear when it is. Their handle and goal can be saved, but the chip-in button stays hidden until payouts work.
- `profiles` gains a `country` column (text, ISO code).

**Later (not v1): other countries, India first.** Options to look at when we get there:

1. A payout partner that supports the country (for example Razorpay or Cashfree for India) behind the same `goals` and `contributions` model.
2. Stripe's own options if its Connect coverage for that country changes.
3. A different flow for that country only, such as supporters paying the retailer directly.

Each needs its own look at legal, tax and money-transmission rules before we build it.
