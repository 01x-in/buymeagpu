import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type { AccountsRepo } from "~/server/accounts";
import type { PaymentsRepo } from "~/server/payments";
import type { PricesRepo } from "~/server/prices";
import type { Db } from "./client";
import { contributions, goals, gpus, priceChecks, profiles, users, webhookEvents, type Gpu } from "./schema";

export function d1AccountsRepo(db: Db): AccountsRepo {
  return {
    async findUser(id) {
      return (await db.select().from(users).where(eq(users.id, id)).get()) ?? null;
    },
    async createUser(row) {
      await db.insert(users).values(row).onConflictDoNothing();
    },
    async findProfileByUser(userId) {
      return (
        (await db
          .select({ userId: profiles.userId, handle: profiles.handle, createdAt: profiles.createdAt })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .get()) ?? null
      );
    },
    async findProfileByHandle(handle) {
      return (
        (await db
          .select({ userId: profiles.userId, handle: profiles.handle, createdAt: profiles.createdAt })
          .from(profiles)
          .where(eq(profiles.handle, handle))
          .get()) ?? null
      );
    },
    async createProfile(row) {
      await db.insert(profiles).values(row);
    },
    async findActiveGpu(gpuId) {
      return (
        (await db
          .select({ id: gpus.id, currentPriceCents: gpus.currentPriceCents })
          .from(gpus)
          .where(and(eq(gpus.id, gpuId), eq(gpus.active, true)))
          .get()) ?? null
      );
    },
    async findActiveGoal(userId) {
      return (await db.select().from(goals).where(and(eq(goals.userId, userId), eq(goals.status, "active"))).get()) ?? null;
    },
    async upsertActiveGoal(row) {
      // Read the card's price in the same statement: a price check that lands after chooseGoal read the card
      // can't be undone by the older price it passed in, which is only the fallback.
      const targetCents = sql<number>`coalesce((select ${gpus.currentPriceCents} from ${gpus} where ${gpus.id} = ${row.gpuId}), ${row.targetCents})`;
      await db
        .insert(goals)
        .values({ ...row, targetCents })
        .onConflictDoUpdate({ target: goals.id, set: { gpuId: row.gpuId, targetCents } });
    },
  };
}

export function d1PaymentsRepo(db: Db): PaymentsRepo {
  return {
    async findGoalPage(handle) {
      return (
        (await db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            goalId: goals.id,
            gpuName: gpus.name,
            targetCents: goals.targetCents,
            raisedCents: goals.raisedCents,
            stripeAccountId: profiles.stripeAccountId,
            chargesEnabled: profiles.stripeChargesEnabled,
            payoutsEnabled: profiles.stripePayoutsEnabled,
          })
          .from(profiles)
          .innerJoin(goals, and(eq(goals.userId, profiles.userId), eq(goals.status, "active")))
          .innerJoin(gpus, eq(gpus.id, goals.gpuId))
          .where(eq(profiles.handle, handle))
          .get()) ?? null
      );
    },
    async insertContribution(row) {
      await db.insert(contributions).values(row);
    },
    async transitionContribution(where, from, to, opts) {
      const match = and(
        "sessionId" in where
          ? eq(contributions.stripeCheckoutSessionId, where.sessionId)
          : eq(contributions.stripePaymentIntentId, where.paymentIntentId),
        inArray(contributions.status, from),
      );
      const update = db
        .update(contributions)
        .set(opts.paymentIntentId ? { status: to, stripePaymentIntentId: opts.paymentIntentId } : { status: to })
        .where(match)
        .returning({ goalId: contributions.goalId, amountCents: contributions.amountCents });
      if (opts.raisedSign === 0) return (await update)[0] ?? null;
      // One batch is one transaction in D1: the goal moves only if the contribution matched, and both commit together.
      const goal = db
        .update(goals)
        .set({
          raisedCents: sql`max(0, ${goals.raisedCents} + ${opts.raisedSign} * (select ${contributions.amountCents} from ${contributions} where ${match}))`,
        })
        .where(sql`${goals.id} = (select ${contributions.goalId} from ${contributions} where ${match})`);
      const [, rows] = await db.batch([goal, update]);
      return rows[0] ?? null;
    },
    async attachPaymentIntent(sessionId, paymentIntentId) {
      await db
        .update(contributions)
        .set({ stripePaymentIntentId: paymentIntentId })
        .where(and(eq(contributions.stripeCheckoutSessionId, sessionId), isNull(contributions.stripePaymentIntentId)));
    },
    async hasEvent(id) {
      return (await db.select({ id: webhookEvents.id }).from(webhookEvents).where(eq(webhookEvents.id, id)).get()) !== undefined;
    },
    async recordEvent(id, type) {
      await db.insert(webhookEvents).values({ id, type, receivedAt: Date.now() }).onConflictDoNothing();
    },
    async setAccountStatus(accountId, status, at) {
      await db
        .update(profiles)
        .set({ stripeChargesEnabled: status.chargesEnabled, stripePayoutsEnabled: status.payoutsEnabled, stripeStatusAt: at })
        .where(and(eq(profiles.stripeAccountId, accountId), lte(profiles.stripeStatusAt, at)));
    },
    async findStripeAccount(userId) {
      return (
        (await db
          .select({ userId: profiles.userId, accountId: profiles.stripeAccountId, country: profiles.country })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .get()) ?? null
      );
    },
    async saveStripeAccountIfNone(userId, accountId, country) {
      await db
        .update(profiles)
        .set({ stripeAccountId: accountId, country })
        .where(and(eq(profiles.userId, userId), isNull(profiles.stripeAccountId)));
      const row = await db.select({ accountId: profiles.stripeAccountId }).from(profiles).where(eq(profiles.userId, userId)).get();
      return row?.accountId ?? accountId;
    },
  };
}

export function d1PricesRepo(db: Db): PricesRepo {
  return {
    async listActiveGpus() {
      return db
        .select({
          id: gpus.id,
          name: gpus.name,
          listPriceCents: gpus.listPriceCents,
          currentPriceCents: gpus.currentPriceCents,
          bestbuySku: gpus.bestbuySku,
        })
        .from(gpus)
        .where(eq(gpus.active, true));
    },
    async savePrice(gpuId, quote, at) {
      // One batch, one transaction: the history row, the card's price and its goals' targets change together.
      await db.batch([
        db.insert(priceChecks).values({ gpuId, priceCents: quote.priceCents, source: quote.source, checkedAt: at }),
        db.update(gpus).set({ currentPriceCents: quote.priceCents, priceSource: quote.source, priceCheckedAt: at }).where(eq(gpus.id, gpuId)),
        db.update(goals).set({ targetCents: quote.priceCents }).where(and(eq(goals.gpuId, gpuId), eq(goals.status, "active"))),
      ]);
    },
  };
}

/** Price checks for a card since a time, oldest first. */
export async function priceHistory(db: Db, gpuId: string, since: number): Promise<Array<{ priceCents: number; checkedAt: number }>> {
  return db
    .select({ priceCents: priceChecks.priceCents, checkedAt: priceChecks.checkedAt })
    .from(priceChecks)
    .where(and(eq(priceChecks.gpuId, gpuId), gte(priceChecks.checkedAt, since)))
    .orderBy(asc(priceChecks.checkedAt));
}

/** The catalog, most expensive first. */
export async function listActiveGpus(db: Db): Promise<Gpu[]> {
  return db.select().from(gpus).where(eq(gpus.active, true)).orderBy(desc(gpus.currentPriceCents));
}

export type DashboardData = {
  handle: string | null;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  /** priceCheckedAt comes from the goal's own card, which may have left the catalog since. */
  goal: { gpuId: string; gpuName: string; targetCents: number; raisedCents: number; priceCheckedAt: number } | null;
};

export async function getDashboardData(db: Db, userId: string): Promise<DashboardData> {
  const profile = await db
    .select({
      handle: profiles.handle,
      stripeAccountId: profiles.stripeAccountId,
      chargesEnabled: profiles.stripeChargesEnabled,
      payoutsEnabled: profiles.stripePayoutsEnabled,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .get();
  const goal = await db
    .select({
      gpuId: goals.gpuId,
      gpuName: gpus.name,
      targetCents: goals.targetCents,
      raisedCents: goals.raisedCents,
      priceCheckedAt: gpus.priceCheckedAt,
    })
    .from(goals)
    .innerJoin(gpus, eq(gpus.id, goals.gpuId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active")))
    .get();
  return {
    handle: profile?.handle ?? null,
    stripeAccountId: profile?.stripeAccountId ?? null,
    chargesEnabled: profile?.chargesEnabled ?? false,
    payoutsEnabled: profile?.payoutsEnabled ?? false,
    goal: goal ?? null,
  };
}
