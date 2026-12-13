import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testD1, type TestD1 } from "../../test/d1";
import { d1AccountsRepo, d1PricesRepo, getDashboardData } from "./repo.server";
import { goals, gpus, profiles, users } from "./schema";

const NOW = 1_797_000_000_000;

let t: TestD1;

beforeEach(async () => {
  t = await testD1();
  await t.db.insert(gpus).values([
    { id: "rtx-5090", maker: "NVIDIA", name: "GeForce RTX 5090", vramGb: 32, listPriceCents: 199_900, currentPriceCents: 199_900, priceCheckedAt: NOW - 1000 },
    { id: "arc-b580", maker: "Intel", name: "Arc B580", vramGb: 12, listPriceCents: 24_900, currentPriceCents: 24_900, priceCheckedAt: NOW - 2000 },
  ]);
  await t.db.insert(users).values({ id: "user_1", name: "Tina", createdAt: NOW });
  await t.db.insert(profiles).values({ userId: "user_1", handle: "tina", createdAt: NOW });
});

afterEach(async () => {
  await t.dispose();
});

async function target(): Promise<number | undefined> {
  return (await t.db.select({ targetCents: goals.targetCents }).from(goals).where(eq(goals.userId, "user_1")).get())?.targetCents;
}

describe("choosing a goal while the daily price check runs", () => {
  it("stores the card's current price, not the one read before the price check saved a new one", async () => {
    // chooseGoal read 199,900¢, then the price check saved 189,900¢, then the goal is written.
    await d1PricesRepo(t.db).savePrice("rtx-5090", { priceCents: 189_900, source: "bestbuy" }, NOW);
    await d1AccountsRepo(t.db).upsertActiveGoal({
      id: "goal_1", userId: "user_1", gpuId: "rtx-5090", targetCents: 199_900, raisedCents: 0, status: "active", createdAt: NOW, fundedAt: null,
    });
    expect(await target()).toBe(189_900);
  });

  it("does the same when switching an existing goal to that card", async () => {
    const accounts = d1AccountsRepo(t.db);
    await accounts.upsertActiveGoal({ id: "goal_1", userId: "user_1", gpuId: "arc-b580", targetCents: 24_900, raisedCents: 0, status: "active", createdAt: NOW, fundedAt: null });
    await d1PricesRepo(t.db).savePrice("rtx-5090", { priceCents: 189_900, source: "bestbuy" }, NOW);
    await accounts.upsertActiveGoal({ id: "goal_1", userId: "user_1", gpuId: "rtx-5090", targetCents: 199_900, raisedCents: 0, status: "active", createdAt: NOW, fundedAt: null });
    expect(await target()).toBe(189_900);
  });
});

describe("getDashboardData", () => {
  it("keeps the goal card's last price check when the card has left the catalog", async () => {
    await d1AccountsRepo(t.db).upsertActiveGoal({ id: "goal_1", userId: "user_1", gpuId: "arc-b580", targetCents: 24_900, raisedCents: 0, status: "active", createdAt: NOW, fundedAt: null });
    await t.db.update(gpus).set({ active: false }).where(eq(gpus.id, "arc-b580"));

    const data = await getDashboardData(t.db, "user_1");

    expect(data.goal).toEqual({ gpuId: "arc-b580", gpuName: "Arc B580", targetCents: 24_900, raisedCents: 0, priceCheckedAt: NOW - 2000 });
  });
});
