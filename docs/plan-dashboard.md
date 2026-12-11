# Plan: the owner's dashboard (payments, payouts, page)

Status: draft for review, 2026-12-11
Prototype: `profile_prototype/dashboard.html` (served by the `prototypes` launch config at `/profile_prototype/dashboard.html`)
Belongs to: milestone 6 (Profiles), next to `plan-profile-editor.md`

## 1. What the dashboard does today, and what it lacks

`/dashboard` shows the goal summary (raised against the card's price, the price check), the payout status with Connect Stripe, the card picker and the README badge, all on one page.

It lacks:

- **The payments themselves.** Every chip-in is in `contributions` (name, note, amount, status, time), but only the running total reaches the owner.
- **A way into Stripe.** Fees, payout dates and bank transfers live in the owner's Stripe Express dashboard, and nothing links there.
- **Editing the page** (the editor plan covers it: `/dashboard/page`).

## 2. Routes

The dashboard becomes five pages under one side nav: Overview, Payments, Your card, Your page, Payouts.

| Path | Kind | What it does |
|---|---|---|
| `/dashboard` | page, signed in | Overview: the goal and its progress, four figures, the last 30 days, the latest five chip-ins, what needs attention (payouts off, a dispute), and a Change card link to Your card. The badge stays here; the card picker moves to Your card. |
| `/dashboard/payments` | page, signed in | Every chip-in across all of the owner's goals, newest first. Filters by status (`?status=succeeded\|refunded\|disputed`), a search on name and note (`?q=`), 25 a page with a cursor (`?before=<created_at>:<id>`). |
| `/dashboard/payments/:id` | page, signed in | One chip-in: amount, what it covered of the card, status, time, the note, the hide-note switch, "Open in Stripe". On a wide screen it opens as a side panel over the list. |
| `POST /dashboard/payments/:id` | form action | `intent=hide-note` or `intent=show-note`. |
| `/dashboard/payments.csv` | resource, signed in | The same rows as the list, filters applied, as CSV: date, name, note, amount, status, payment id. `Content-Disposition: attachment`. |
| `/dashboard/card` | page, signed in | Your card (decided 2026-12-11: its own page, not part of the editor): the current card with what is raised, and the catalog with today's prices, each card showing how funded the owner would be at its price. Picking one asks in place: "Switch your goal to the RTX 5090? Your goal becomes $1,999. The $1,016 already raised stays." |
| `POST /dashboard/card` | form action | `gpuId`: sets the active goal's card and target to today's price (the existing `/dashboard` action moves here). |
| `/dashboard/page` | page, signed in | The profile editor (`plan-profile-editor.md`). |
| `/dashboard/payouts` | page, signed in | Country, Stripe status (charges on, payouts on), what Stripe still needs, and "Open Stripe dashboard". |
| `POST /dashboard/stripe/login` | action | Creates a one-time Express login link (`stripe.accounts.createLoginLink`) and redirects to it. Links expire after a few minutes, so they are made per click, never stored or rendered into the page. |

Every route checks that the signed-in user owns the goal or contribution it reads. A contribution id belonging to someone else is a 404, not a 403, so ids cannot be probed.

## 3. What the owner sees, and what stays in Stripe

| Shown on the dashboard | Left to Stripe's dashboard |
|---|---|
| Gross amount of each chip-in, the supporter's name and note as typed, status, time | Stripe's fee per charge, net amounts, the balance |
| Totals: raised (succeeded only), supporters, this month, the largest chip-in | Payout schedule, each payout and the bank account |
| Refunded and disputed chip-ins, marked, never counted in raised | Issuing a refund, answering a dispute (the charge is the owner's, section 6.3 of the architecture) |

`pending` and `failed` rows are not shown: a pending row is an abandoned Checkout until the webhook says otherwise. A pending row older than a day stays in the table for support only.

Supporter emails are never stored or shown: Stripe Checkout collects them on the owner's account, where the owner can see them under the payment.

## 4. Data

No new tables. Two changes, both backward compatible:

```
contributions
  note_hidden   integer default 0     -- also in plan-profile-editor.md (one migration, 0005)
index contributions_goal_created on contributions (goal_id, created_at desc, id)
```

- The list query joins `contributions` to the owner's `goals` (all statuses, so past goals' chip-ins stay visible) and pages with the `(created_at, id)` cursor.
- Figures are computed in SQL per request (sums and counts over at most a few thousand rows a goal). No cached totals beyond `goals.raised_cents`, which the webhook already keeps.
- The 30-day chart groups succeeded rows by UTC day.
- Search uses `LIKE` on name and note through Drizzle's `like()`; notes are 280 characters at most, so no full-text index.

## 5. Copy and states

- Empty: "No chip-ins yet. Share your page or add the badge to your README." with the page link and the badge.
- Payouts off: one notice at the top of the overview, "Payouts aren't set up yet. Supporters can't chip in until they are." and the Connect Stripe button.
- A dispute: "A chip-in from {name} is disputed. Answer it in Stripe before {date}." Stripe's `evidence_details.due_by` comes with `charge.dispute.created`; store it as `disputes_due_at` on the contribution only if we decide to show the date (decision 3).
- Amounts in USD with cents only when there are cents (`formatUsd`), times in the owner's browser time zone.

## 6. Stories

Test-first (Vitest in the Workers pool), committed with the story id, on `milestone/profiles`.

| Id | Story | Done when |
|---|---|---|
| D-01 | Payments repo | `listContributions(userId, { status, q, before, limit })`, `getContribution(userId, id)`, `setNoteHidden(userId, id, hidden)`, `dashboardFigures(userId)`; tests prove another user's rows are never returned and the cursor never skips or repeats a row. |
| D-02 | Migration | `0005` carries `note_hidden` and the `(goal_id, created_at, id)` index; the migration check passes. |
| D-03 | Overview | `/dashboard` with the figures, the 30-day chart, the latest five, the attention notices; the badge kept; route tests for empty, payouts off, a dispute. |
| D-03b | Your card | `/dashboard/card` and its action, moved from `/dashboard`; the confirm step; route tests for switching, the raised amount kept, a card no longer in the catalog. |
| D-04 | Payments list and detail | `/dashboard/payments` with filters, search, paging, the detail panel and the hide-note action; 404 on someone else's id. |
| D-05 | CSV export | `/dashboard/payments.csv` with the filters; values that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet never runs a supporter's note as a formula. |
| D-06 | Stripe login link | `POST /dashboard/stripe/login` with the Stripe gateway faked in tests; refused when the owner has no Express account. |
| D-07 | Side nav and end-to-end | The four-page nav; Playwright: chip in with a test card, see it on the overview and in payments, hide its note, see the note gone from `/:handle`. |

D-01 to D-05 can be built against the test D1 before Clerk lands; every route needs Clerk's session for real use (same gate as the editor).

## 7. Decisions needed

1. **Where it sits.** Recommended: in milestone 6 with the editor, so owners can see their money at launch. Alternative: ship the editor first and the payments pages in launch week.
2. **Supporter names in the CSV.** Recommended: yes, as typed (the owner already sees them on the page). Alternative: leave names out of exports.
3. **Dispute deadlines.** Show Stripe's evidence due date (needs one more column and the webhook to store it), or only say "Answer it in Stripe".
4. **Thank-you replies.** Not in this plan. A later option: the owner writes one reply per chip-in, shown under the note on the page.
