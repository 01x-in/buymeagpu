import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
