import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testD1, type TestD1 } from "../../test/d1";
import { d1AccountsRepo, d1IdentityRepo, findHandleRedirect } from "./repo.server";
import { profiles, users } from "./schema";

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

  it("lets the link be claimed once the redirect has ended", async () => {
    await d1IdentityRepo(t.db).moveHandle("owner", "alpha", "beta", NOW + 90 * DAY, NOW);
    expect(await d1AccountsRepo(t.db).createProfile({ userId: "claimant", handle: "alpha", createdAt: NOW + 90 * DAY + 1 })).toBe(true);
  });

  it("still throws on a handle another profile holds", async () => {
    await expect(d1AccountsRepo(t.db).createProfile({ userId: "claimant", handle: "alpha", createdAt: NOW })).rejects.toThrow(/UNIQUE/);
  });
});
