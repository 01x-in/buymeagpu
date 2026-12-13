import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";
import { getDb, type Db } from "~/db/client";

const MIGRATIONS = fileURLToPath(new URL("../migrations", import.meta.url));

export type TestD1 = { db: Db; d1: D1Database; dispose: () => Promise<void> };

/** A fresh in-memory local D1 (never a remote database) with every migration applied. */
export async function testD1(): Promise<TestD1> {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
  const d1 = proxy.env.DB;
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const statements = readFileSync(`${MIGRATIONS}/${file}`, "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const statement of statements) await d1.prepare(statement).run();
  }
  return { db: getDb(d1), d1, dispose: () => proxy.dispose() };
}
