import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
});

export type Gpu = typeof gpus.$inferSelect;

/** Our copy of what we need from Clerk; id is the Clerk user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  githubLogin: text("github_login"),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: integer("created_at").notNull(),
});

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id),
  handle: text("handle").notNull().unique(),
  bio: text("bio"),
  stripeAccountId: text("stripe_account_id").unique(),
  stripeChargesEnabled: integer("stripe_charges_enabled", { mode: "boolean" }).notNull().default(false),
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
