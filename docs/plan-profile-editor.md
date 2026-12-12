# Plan: profile pages and the profile editor

Status: built on milestone/profiles (P-01 to P-10), 2026-12-12; P-11 (imports) still to come
Prototypes: `profile_prototype/` (template, four example profiles, editor), `prototype/tushar.html` (first single page)

## Built: where it differs from the plan

- **The editor's API** is its own resource route, `POST /dashboard/page/api`, so the editor's `fetch` gets the JSON back directly; `/dashboard/page` is the page alone.
- **The preview** gets the draft through `sessionStorage` and reloads, rather than by `postMessage`: the kit's scripts (effect, moment, diagram) then always run on a page that does not change under them. `postMessage` carries only "scroll to this section", checked for the origin and the parent window (`app/lib/preview-bridge.ts`).
- **Page link changes** are limited to one a day, and each owner keeps only their latest old link redirecting (found in a security review). Old links redirect with 302 and `no-store`, since the mapping expires.
- **Errors in the editor** show under a field once it is touched, or for all fields after a Publish attempt.
- **Signing in locally**: `DEV_SIGNED_IN_USER` in `.dev.vars` (development.md) until Clerk lands; builds drop it.
- **End-to-end tests**: the repo has no Playwright yet. The flows of P-04 and P-10 were checked by hand in the browser on the local database; adding Playwright is a task of its own.

## 1. What we are building

Today `/:handle` shows the card, the progress bar and the chip-in box. This milestone turns it into a full profile: who the owner is, the work they publish (GitHub, Hugging Face, Kaggle, arXiv), what the card will run, and their papers and accounts. Owners fill it in on a new dashboard page with a live preview.

The prototype's split holds in the app:

| Owned by | Fields | Where it comes from |
|---|---|---|
| The owner, stored outside the document | an optional title (Dr, Prof, Mr, Mrs, Ms, Miss, Mx), first name, last name, the page link (handle) | `users.title`, `users.first_name`, `users.last_name` (Clerk's own `firstName` and `lastName`, kept in step), `profiles.handle`; edited in the editor's About you section |
| The system | avatar, the card, price, raised, supporters, the latest chip-ins | `users`, `goals`, `gpus`, `contributions`; the card is picked on the dashboard's Your card page, never in the editor |
| The owner | role, lead line, linked accounts, projects, the statement, the plan, papers and the chart | one JSON document per profile, written by the editor |
| Buy me a GPU | the payout sentence, the close | the template |

Every owner section is optional. A new account with only a goal still gets a whole page: hero, chip-in, close. Profiles carry no questions section (decided 2026-12-11).

### Not in this milestone

- Pulling projects from GitHub or Hugging Face automatically (section 7 says why it comes second).
- Photo or file uploads, custom colours, reordering sections, more than one page per person.
- A public supporter wall beyond the six latest chip-ins already in the hero.

## 2. Routes

| Path | Kind | What it does |
|---|---|---|
| `/:handle` | page, server-rendered | The profile from the **published** document plus live goal data. Same URL as today. |
| `/dashboard/page` | page, signed in | The editor: the form on the left, the preview on the right. |
| `/dashboard/page/preview` | page, signed in, `noindex` | The profile component alone, rendered from a draft it receives by `postMessage` from the editor. Shown in the editor's iframe. |
| `PUT /dashboard/page` (action, `intent=save`) | form action | Saves the draft. Body: `{ version, document }`. |
| `POST /dashboard/page` (action, `intent=publish`) | form action | Copies the saved draft to published. Body: `{ version }`. |
| `POST /dashboard/page` (action, `intent=discard`) | form action | Resets the draft to the published document. |

Why an iframe for the preview: the profile uses viewport-height sections (`100svh`) and its own stylesheet. In an iframe at 1440x900 or 390x844, scaled down, it looks exactly like the live page and its CSS never touches the dashboard's. The preview route renders the same `ProfilePage` component as `/:handle`, so the two cannot drift.

`page` joins the reserved handles (with `preview` already covered by being under `/dashboard`).

## 3. Data model

One new table. The document is read and written whole, never queried by field, so it is stored as JSON and checked with Zod on every write and read.

```
profile_pages
  user_id         text pk -> users.id
  draft_json      text                 -- the editor's working copy (Zod: ProfileDocument)
  published_json  text null            -- what /:handle shows; null until first publish
  schema_version  integer              -- 1; lets us migrate documents later
  version         integer              -- +1 on every save; optimistic concurrency
  updated_at      integer
  published_at    integer null
```

And one column, so an owner can hide a supporter's note without editing it:

```
contributions
  note_hidden     integer default 0    -- 0/1, set from the editor's supporters list
```

Migration `0005_profile_pages.sql`: create the table, add the column. Backward compatible: today's code ignores both (section 10 of the architecture).

### The document

`app/lib/profile-document.ts`: a Zod schema ported from `profile_prototype/profile.schema.json`, minus the fields stored elsewhere (handle, first and last name, goal, supporters). Limits stay as in the prototype, because they are what keep each section inside one screen. Extra rules the prototype did not enforce:

- Plain text only in every field. Escaped on output (React does this); no markdown, no HTML.
- Link URLs must be `https:` and match the service's own host (`github.com/<login>`, `huggingface.co/<user>`, `kaggle.com/<user>`, `scholar.google.com/...`, `orcid.org/...`, `linkedin.com/in/...`, `arxiv.org/abs/...`). No free links: a profile page must not become a phishing page that looks like ours.
- Numbers in the chart and table are finite and bounded; series 2 to 12 points.
- `ProfileDocument` is `.strict()`: unknown keys are refused, not stored.

### Names and the page link (decided 2026-12-11)

- **An optional title** (Dr, Prof, Mr, Mrs, Ms, Miss, Mx, or none) goes before the full name in the page title and the hero, never before the first name alone. Clerk has no title field, so it lives on `users` only.
- **First name and last name** replace one name field. The first name is used alone in headings and lines ("Stephan's projects"); both together in the page title and the hero. They live on `users` (`first_name`, `last_name`, replacing `name`), so the sign-in dialog, the dashboard and the profile agree, and are written back to Clerk.
- **Page link** is the editor's label for the handle. Changing it runs the same checks as claiming one (reserved words, length, taken). The old link redirects to the new one for 90 days, so README badges and shared links keep working (`handle_redirects` table: `old_handle`, `user_id`, `expires_at`).

## 4. Saving and publishing

- **Autosave:** the editor saves the draft 1.5 s after the last change, and on leaving the page. The status line says "Saved" or "Saving".
- **Conflicts:** each save sends the `version` it was based on. A stale version gets a `409` Problem Details response; the editor shows "This page was changed in another tab. Reload to see the latest" and keeps the unsaved text on screen.
- **Publish:** one button, enabled when the draft differs from published. `/:handle` changes at once; the badge and share image caches keep their own 5 and 10 minute lifetimes.
- **Discard changes:** back to the published document.
- **Errors:** RFC 7807, field-level `errors` mapped to the editor's fields (the same shape the chip-in form uses).
- **Limits:** 60 saves a minute per user (Workers rate limiting binding), documents over 64 KB refused.

## 5. Rendering

- `app/components/profile/`: one component per section (`ProfileHero`, `ProjectsWindow`, `Statement`, `PlanDiagram`, `ChipIn`, `WritingAndAccounts`, `ProfileClose`) and `ProfilePage` that composes them, each taking typed props. A section whose data is missing renders nothing.
- `/:handle` loader: published document (Zod-parsed) + goal + latest six succeeded contributions with `note_hidden = 0` + profile + user. No published document yet: the page renders the system sections only, as today.
- **The look:** the prototype uses the taste-skill kit (`system.css`, cards, motion, layout, icons, the `silk-folds` effect, the `letters-assemble` moment, diagrams). Copy only those files into `public/kit/` as plain static assets (well under 1 MB; the full 37 MB kit stays out of the app), and the brand icons the sources use into `public/icons/`. The chart is server-rendered SVG (the prototype's `chart()`), so it costs no script.
- **The existing chip-in form** (`ChipInForm`, `POST /:handle`) moves into the `ChipIn` section unchanged; payments code is untouched.
- **Head:** title and description from the name, role and card, as in `template.mjs`; `og:image` stays `/og/<handle>.png`.

## 6. The editor

Built from `profile_prototype/editor.html` as React:

- The section cards, the "On page" switches, the repeatable lists (add, move, remove, open), character counts from the Zod limits (the card picker moved to the dashboard's Your card page, decided 2026-12-11; the goal, as `/dashboard` does today), the read-only supporters list with a "Hide note" toggle.
- Focus in a section scrolls the preview to it. Desktop and phone preview widths.
- **Start from a template:** a new owner picks Student, Engineer, Data scientist or Researcher. The template switches on the sections that role usually fills and shows hint text in the empty fields. It never fills in example content; the four prototype personas stay demos only.
- `/dashboard` gets an "Edit your page" link and shows "Unpublished changes" when the draft differs.
- The editor is a client-heavy page; it is lazy-loaded so the rest of the dashboard stays light.

## 7. Importing from linked accounts (second phase)

The prototype says projects are "pulled from linked accounts". In the first phase owners type them in. The import comes second because it needs:

- GitHub: the owner's login from Clerk's GitHub connection (already stored as `users.github_login`), then the public REST API for their top repositories by stars. Unauthenticated calls are limited to 60 an hour per IP, so it runs server-side with an app token and caches per user for a day.
- Hugging Face: the public API by username (models, datasets, Spaces with downloads and likes); the owner types their username, since Clerk has no Hugging Face sign-in.
- Kaggle and arXiv: no simple public profile API; stay manual.

Import fills the projects list as suggestions the owner keeps or removes; it never overwrites what they wrote.

## 8. Stories

Each story is test-first (Vitest in the Workers pool), committed with its id, on branch `milestone/profiles`.

| Id | Story | Done when |
|---|---|---|
| P-01 | Document schema | `ProfileDocument` Zod schema with tests for every limit, the URL host rules and `.strict()`; the four prototype profiles (minus system fields) parse. |
| P-02 | Table and repo | Migration 0005; `ProfilePagesRepo` with `getDraft`, `getPublished`, `saveDraft(version)` returning conflict on a stale version, `publish(version)`, `discard`; tests against a test D1. |
| P-03 | Profile components | `ProfilePage` and the section components; render tests: each optional section absent renders nothing, text is escaped, hidden notes never show. |
| P-04 | Public page | `/:handle` uses `ProfilePage`; existing goal-page and payment tests still pass; Playwright: a published profile shows its sections and the chip-in still reaches Stripe test Checkout. |
| P-05 | Kit assets | The kit subset and icons in `public/`; a test that every asset the components reference exists; page weight checked. |
| P-06 | Editor actions | `/dashboard/page` loader and the save, publish and discard actions; signed-out gets the sign-in dialog; another user's draft is never readable; 409 and 422 as Problem Details. |
| P-07 | Editor UI | The form (first and last name, role, page link, lead), lists, switches, counts, hide-note toggle, autosave and status line; component tests for add, move, remove and the limits. |
| P-08 | Live preview | `/dashboard/page/preview` and the `postMessage` bridge (origin checked both ways); desktop and phone widths; focus scrolls the preview. |
| P-09 | Role templates | The four starting templates with hint text; picking one on an empty profile switches sections on. |
| P-10 | Dashboard link and end-to-end | "Edit your page" on `/dashboard`; Playwright: sign in, edit, publish, see the change on `/:handle`. |
| P-11 (phase 2) | GitHub and Hugging Face import | Server-side fetch with caching and rate limits; suggestions only. |

## 9. Gates and dependencies

- **Clerk must be wired first.** `getSignedInPerson` still returns `null`, so no one can reach the editor in a real deploy. P-01 to P-05 do not need sign-in and can start now; P-06 onwards need the Clerk keys (milestone 2's open item).
- **Human gate before P-06:** review the published profile on beta (P-04) and agree the sections and limits before the editor is built around them.
- **Human gate before release:** none left open; the decisions are below.

## 10. Decisions (all made 2026-12-11)

1. **Milestone order.** Profiles are milestone 6, before Launch (now 7), so the public page people share at launch is the full profile.
2. **Draft, then publish.** Edits autosave to `draft_json`; `/:handle` changes only on Publish; Discard returns to the published document (section 4).
3. **Pronoun field.** The editor asks for their, his or her, and new profiles start on "their". The first name is used in headings ("Stephan's projects").
4. **Listed services only.** Links must be `https:` on the listed services' own hosts (section 3); no personal website or free links.
5. **Kit subset in `public/kit/`.** Only the files the profile uses are copied as static assets (P-05), with the brand icons in `public/icons/`; the full kit stays out of the app.
