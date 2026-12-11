import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** The curated GPU catalog (docs/architecture.md, section 5). Money in integer cents, times in Unix ms. */
export const gpus = sqliteTable("gpus", {
  id: text("id").primaryKey(),
  maker: text("maker", { enum: ["NVIDIA", "AMD", "Intel"] }).notNull(),
  name: text("name").notNull(),
  vramGb: integer("vram_gb").notNull(),
  listPriceCents: integer("list_price_cents").notNull(),
  currentPriceCents: integer("current_price_cents").notNull(),
  priceSource: text("price_source").notNull().default("list"),
  priceCheckedAt: integer("price_checked_at").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  /** Best Buy's SKU for this card, when we have one: the Best Buy price source looks it up. */
  bestbuySku: text("bestbuy_sku"),
});

export type Gpu = typeof gpus.$inferSelect;

/** One row per card per daily check that found a price. */
export const priceChecks = sqliteTable(
  "price_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gpuId: text("gpu_id").notNull().references(() => gpus.id),
    priceCents: integer("price_cents").notNull(),
    source: text("source").notNull(),
    checkedAt: integer("checked_at").notNull(),
  },
  (t) => [index("price_checks_gpu_time").on(t.gpuId, t.checkedAt)],
);

/** Our copy of what we need from Clerk; id is the Clerk user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  githubLogin: text("github_login"),
  name: text("name").notNull(),
  /** Set in the profile editor (plan-profile-editor.md): an optional title, and the name in two parts. */
  title: text("title", { enum: ["Dr", "Prof", "Mr", "Mrs", "Ms", "Miss", "Mx"] }),
  firstName: text("first_name"),
  lastName: text("last_name"),
  avatarUrl: text("avatar_url"),
  createdAt: integer("created_at").notNull(),
});

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id),
  handle: text("handle").notNull().unique(),
  bio: text("bio"),
  stripeAccountId: text("stripe_account_id").unique(),
  stripeChargesEnabled: integer("stripe_charges_enabled", { mode: "boolean" }).notNull().default(false),
  stripePayoutsEnabled: integer("stripe_payouts_enabled", { mode: "boolean" }).notNull().default(false),
  /** Stripe's `created` time of the account.updated event last applied, so older ones are ignored. */
  stripeStatusAt: integer("stripe_status_at").notNull().default(0),
  country: text("country"),
  createdAt: integer("created_at").notNull(),
});

/** One active goal per user in v1; enforced by the partial unique index in the migration. */
export const goals = sqliteTable(
  "goals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    gpuId: text("gpu_id").notNull().references(() => gpus.id),
    targetCents: integer("target_cents").notNull(),
    raisedCents: integer("raised_cents").notNull().default(0),
    status: text("status", { enum: ["active", "funded", "closed"] }).notNull().default("active"),
    createdAt: integer("created_at").notNull(),
    fundedAt: integer("funded_at"),
  },
  (t) => [uniqueIndex("goals_one_active_per_user").on(t.userId).where(sql`status = 'active'`)],
);

export const contributions = sqliteTable(
  "contributions",
  {
    id: text("id").primaryKey(),
    goalId: text("goal_id").notNull().references(() => goals.id),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency", { enum: ["usd"] }).notNull().default("usd"),
    supporterName: text("supporter_name"),
    note: text("note"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").notNull().unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    status: text("status", { enum: ["pending", "succeeded", "failed", "refunded", "disputed"] }).notNull().default("pending"),
    /** The owner hid the supporter's note from their page; the chip-in still counts. */
    noteHidden: integer("note_hidden", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("contributions_goal").on(t.goalId)],
);

/** Stripe event ids already handled, so a re-sent event changes nothing. */
export const webhookEvents = sqliteTable("webhook_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  receivedAt: integer("received_at").notNull(),
});

/** One profile page per owner: the editor's draft and the published document, as JSON checked by
 *  app/lib/profile-document.ts. `version` moves on every write, so a stale save is refused. */
export const profilePages = sqliteTable("profile_pages", {
  userId: text("user_id").primaryKey().references(() => users.id),
  draftJson: text("draft_json").notNull(),
  publishedJson: text("published_json"),
  schemaVersion: integer("schema_version").notNull().default(1),
  version: integer("version").notNull(),
  updatedAt: integer("updated_at").notNull(),
  publishedAt: integer("published_at"),
});

/** An old page link that still leads to its owner for a while after the link changed. */
export const handleRedirects = sqliteTable(
  "handle_redirects",
  {
    oldHandle: text("old_handle").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [index("handle_redirects_user").on(t.userId)],
);
