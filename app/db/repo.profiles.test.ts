import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claimHandle } from "~/server/accounts";
import { testD1, type TestD1 } from "../../test/d1";
import { getDb } from "./client";
import { d1AccountsRepo, d1IdentityRepo, findHandleRedirect } from "./repo.server";
import { profiles, users } from "./schema";

const WRITE = /^\s*(insert|update|delete|replace)\b/i;

/**
 * The same database, but `before` runs once, just ahead of the first write sent through it (a write statement or a
 * batch). Reads go straight through. That is the worst moment for another request to land: any checks the caller
 * made before writing are already stale, so only a check made inside the write itself can still see the change.
 */
function beforeFirstWrite(d1: D1Database, before: () => Promise<void>): D1Database {
  let pending: Promise<void> | null = null;
  const fire = (): Promise<void> => (pending ??= before());
  const real = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  const wrap = (stmt: D1PreparedStatement, write: boolean): D1PreparedStatement => {
    const proxy = new Proxy(stmt, {
      get(target, prop) {
        if (prop === "bind") return (...values: unknown[]) => wrap(target.bind(...values), write);
        const value: unknown = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        if (write && (prop === "run" || prop === "all" || prop === "first" || prop === "raw")) {
          return async (...args: unknown[]) => {
            await fire();
            return Reflect.apply(value, target, args);
          };
        }
        return value.bind(target);
      },
    });
    real.set(proxy, stmt);
    return proxy;
  };
  return new Proxy(d1, {
    get(target, prop) {
      if (prop === "prepare") return (query: string) => wrap(target.prepare(query), WRITE.test(query));
      if (prop === "batch") {
        return async (stmts: D1PreparedStatement[]) => {
          await fire();
          return target.batch(stmts.map((s) => real.get(s) ?? s));
        };
      }
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const NOW = 1_797_000_000_000;
const DAY = 86_400_000;

let t: TestD1;

beforeEach(async () => {
  t = await testD1();
  await t.db.insert(users).values([
    { id: "owner", name: "Owner", createdAt: NOW },
    { id: "claimant", name: "Claimant", createdAt: NOW },
  ]);
  await t.db.insert(profiles).values({ userId: "owner", handle: "alpha", createdAt: NOW });
});

afterEach(async () => {
  await t.dispose();
});

describe("claiming a link while its owner moves off it", () => {
  it("refuses the claim inside the insert once the move has reserved the old link", async () => {
    // The claimant's isRedirecting check ran before this move; only the insert itself stands between them.
    expect(await d1IdentityRepo(t.db).moveHandle("owner", "alpha", "beta", NOW + 90 * DAY, NOW)).toBe(true);

    expect(await d1AccountsRepo(t.db).createProfile({ userId: "claimant", handle: "alpha", createdAt: NOW + 1 })).toBe(false);
    expect(await d1AccountsRepo(t.db).findProfileByUser("claimant")).toBeNull();
    expect(await findHandleRedirect(t.db, "alpha", NOW + 1)).toBe("beta");
  });

  it("refuses a claim whose checks all passed when the owner moves off the link just before the claim writes", async () => {
    // The claimant's reads saw "alpha" free (a stale read: say, a replica behind the primary); the owner's move then
    // lands right before the claim's first write. A check-then-insert createProfile would hand "alpha" over here.
    const racing = getDb(beforeFirstWrite(t.d1, async () => {
      expect(await d1IdentityRepo(t.db).moveHandle("owner", "alpha", "beta", NOW + 90 * DAY, NOW)).toBe(true);
    }));
    const stale = { ...d1AccountsRepo(racing), findProfileByHandle: async () => null, isRedirecting: async () => false };

    expect(await claimHandle(stale, "claimant", "alpha", NOW + 1)).toEqual({ ok: false, reason: "taken" });
    expect(await d1AccountsRepo(t.db).findProfileByUser("claimant")).toBeNull();
    expect(await findHandleRedirect(t.db, "alpha", NOW + 1)).toBe("beta");
  });

  it("lets the link be claimed once the redirect has ended", async () => {
    await d1IdentityRepo(t.db).moveHandle("owner", "alpha", "beta", NOW + 90 * DAY, NOW);
    expect(await d1AccountsRepo(t.db).createProfile({ userId: "claimant", handle: "alpha", createdAt: NOW + 90 * DAY + 1 })).toBe(true);
  });

  it("still throws on a handle another profile holds", async () => {
    await expect(d1AccountsRepo(t.db).createProfile({ userId: "claimant", handle: "alpha", createdAt: NOW })).rejects.toThrow(/UNIQUE/);
  });
});
