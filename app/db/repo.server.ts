import { and, desc, eq, sql } from "drizzle-orm";
import type { AccountsRepo } from "~/server/accounts";
import type { PaymentsRepo } from "~/server/payments";
import type { Db } from "./client";
import { contributions, goals, gpus, profiles, users, webhookEvents, type Gpu } from "./schema";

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
      await db
        .insert(goals)
        .values(row)
        .onConflictDoUpdate({ target: goals.id, set: { gpuId: row.gpuId, targetCents: row.targetCents } });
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
    async setContributionStatus(where, status, paymentIntentId) {
      const match =
        "sessionId" in where
          ? eq(contributions.stripeCheckoutSessionId, where.sessionId)
          : eq(contributions.stripePaymentIntentId, where.paymentIntentId);
      const row = await db
        .select({ goalId: contributions.goalId, amountCents: contributions.amountCents, before: contributions.status })
        .from(contributions)
        .where(match)
        .get();
      if (!row) return null;
      await db
        .update(contributions)
        .set(paymentIntentId ? { status, stripePaymentIntentId: paymentIntentId } : { status })
        .where(match);
      return row;
    },
    async addRaised(goalId, deltaCents) {
      await db
        .update(goals)
        .set({ raisedCents: sql`max(0, ${goals.raisedCents} + ${deltaCents})` })
        .where(eq(goals.id, goalId));
    },
    async recordEvent(id, type) {
      const inserted = await db
        .insert(webhookEvents)
        .values({ id, type, receivedAt: Date.now() })
        .onConflictDoNothing()
        .returning({ id: webhookEvents.id });
      return inserted.length > 0;
    },
    async setChargesEnabled(accountId, enabled) {
      await db.update(profiles).set({ stripeChargesEnabled: enabled }).where(eq(profiles.stripeAccountId, accountId));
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
    async saveStripeAccount(userId, accountId, country) {
      await db.update(profiles).set({ stripeAccountId: accountId, country }).where(eq(profiles.userId, userId));
    },
  };
}

/** The catalog, most expensive first. */
export async function listActiveGpus(db: Db): Promise<Gpu[]> {
  return db.select().from(gpus).where(eq(gpus.active, true)).orderBy(desc(gpus.currentPriceCents));
}

export type DashboardData = {
  handle: string | null;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  goal: { gpuId: string; gpuName: string; targetCents: number; raisedCents: number } | null;
};

export async function getDashboardData(db: Db, userId: string): Promise<DashboardData> {
  const profile = await db
    .select({ handle: profiles.handle, stripeAccountId: profiles.stripeAccountId, chargesEnabled: profiles.stripeChargesEnabled })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .get();
  const goal = await db
    .select({ gpuId: goals.gpuId, gpuName: gpus.name, targetCents: goals.targetCents, raisedCents: goals.raisedCents })
    .from(goals)
    .innerJoin(gpus, eq(gpus.id, goals.gpuId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active")))
    .get();
  return {
    handle: profile?.handle ?? null,
    stripeAccountId: profile?.stripeAccountId ?? null,
    chargesEnabled: profile?.chargesEnabled ?? false,
    goal: goal ?? null,
  };
}
