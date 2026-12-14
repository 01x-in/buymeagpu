import { and, asc, count, desc, eq, exists, gt, gte, inArray, isNull, lte, max, ne, notExists, or, sql } from "drizzle-orm";
import type { AccountsRepo } from "~/server/accounts";
import type { PaymentsRepo } from "~/server/payments";
import type { PricesRepo } from "~/server/prices";
import { HANDLE_REDIRECT_MS, type IdentityRepo, type NotesRepo } from "~/server/profile-editor";
import type { ProfilePagesRepo } from "~/server/profile-pages";
import type { ProfileViewRaw } from "~/server/profile-view";
import type { Db } from "./client";
import { contributions, goals, gpus, handleRedirects, priceChecks, profilePages, profiles, users, webhookEvents, type Gpu } from "./schema";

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
      // One batch is one D1 transaction: insert, then take the row back out if an unexpired redirect holds the handle.
      // moveHandle reserves the old link before it releases it, so a claim racing a move either hits the unique
      // handle (the move hasn't released it yet) or the redirect (it has); the link is never handed to the claimant.
      const reserved = db
        .select({ h: handleRedirects.oldHandle })
        .from(handleRedirects)
        .where(and(eq(handleRedirects.oldHandle, row.handle), gt(handleRedirects.expiresAt, row.createdAt)));
      const [, undone] = await db.batch([
        db.insert(profiles).values(row),
        db
          .delete(profiles)
          .where(and(eq(profiles.userId, row.userId), eq(profiles.handle, row.handle), exists(reserved)))
          .returning({ userId: profiles.userId }),
      ]);
      return undone.length === 0;
    },
    async isRedirecting(handle, now) {
      const row = await db
        .select({ h: handleRedirects.oldHandle })
        .from(handleRedirects)
        .where(and(eq(handleRedirects.oldHandle, handle), gt(handleRedirects.expiresAt, now)))
        .get();
      return row !== undefined;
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

export function d1ProfilePagesRepo(db: Db): ProfilePagesRepo {
  return {
    async find(userId) {
      return (await db.select().from(profilePages).where(eq(profilePages.userId, userId)).get()) ?? null;
    },
    async insert(row) {
      const inserted = await db.insert(profilePages).values(row).onConflictDoNothing().returning({ userId: profilePages.userId });
      return inserted.length > 0;
    },
    async updateIfVersion(userId, expected, patch) {
      // One conditional UPDATE: it changes the row only while nobody else has saved since `expected`.
      const updated = await db
        .update(profilePages)
        .set(patch)
        .where(and(eq(profilePages.userId, userId), eq(profilePages.version, expected)))
        .returning({ userId: profilePages.userId });
      return updated.length > 0;
    },
  };
}

/** Everything the public profile page shows for a handle with an active goal, or null. */
export async function getProfileView(db: Db, handle: string): Promise<(ProfileViewRaw & { goalId: string; stripeAccountId: string | null; chargesEnabled: boolean; payoutsEnabled: boolean }) | null> {
  const row = await db
    .select({
      handle: profiles.handle,
      stripeAccountId: profiles.stripeAccountId,
      chargesEnabled: profiles.stripeChargesEnabled,
      payoutsEnabled: profiles.stripePayoutsEnabled,
      userName: users.name,
      title: users.title,
      firstName: users.firstName,
      lastName: users.lastName,
      goalId: goals.id,
      targetCents: goals.targetCents,
      raisedCents: goals.raisedCents,
      gpuName: gpus.name,
      maker: gpus.maker,
      vramGb: gpus.vramGb,
      publishedJson: profilePages.publishedJson,
    })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .innerJoin(goals, and(eq(goals.userId, profiles.userId), eq(goals.status, "active")))
    .innerJoin(gpus, eq(gpus.id, goals.gpuId))
    .leftJoin(profilePages, eq(profilePages.userId, profiles.userId))
    .where(eq(profiles.handle, handle))
    .get();
  if (!row) return null;
  const paid = and(eq(contributions.goalId, row.goalId), eq(contributions.status, "succeeded"));
  const [supporters, latest] = await Promise.all([
    db.select({ n: count() }).from(contributions).where(paid).get(),
    db
      .select({ supporterName: contributions.supporterName, note: contributions.note, noteHidden: contributions.noteHidden, amountCents: contributions.amountCents })
      .from(contributions)
      .where(paid)
      .orderBy(desc(contributions.createdAt))
      .limit(6),
  ]);
  return { ...row, publishedJson: row.publishedJson ?? null, supporters: supporters?.n ?? 0, latest };
}

export function d1IdentityRepo(db: Db): IdentityRepo {
  return {
    async find(userId) {
      return (
        (await db
          .select({ handle: profiles.handle, title: users.title, firstName: users.firstName, lastName: users.lastName })
          .from(profiles)
          .innerJoin(users, eq(users.id, profiles.userId))
          .where(eq(profiles.userId, userId))
          .get()) ?? null
      );
    },
    async saveNames(userId, names) {
      await db.update(users).set(names).where(eq(users.id, userId));
    },
    async ownerOf(handle, now) {
      const profile = await db.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.handle, handle)).get();
      if (profile) return profile.userId;
      const redirect = await db
        .select({ userId: handleRedirects.userId })
        .from(handleRedirects)
        .where(and(eq(handleRedirects.oldHandle, handle), gt(handleRedirects.expiresAt, now)))
        .get();
      return redirect?.userId ?? null;
    },
    async moveHandle(userId, from, to, redirectUntil, now) {
      // 1. Reserve the old link first: from here on claiming it is refused (isRedirecting), so it is never free.
      await db
        .insert(handleRedirects)
        .values({ oldHandle: from, userId, expiresAt: redirectUntil })
        .onConflictDoUpdate({ target: handleRedirects.oldHandle, set: { userId, expiresAt: redirectUntil } });
      // 2. Move the link only while no other user's unexpired redirect holds it; the unique index on
      //    profiles.handle refuses a link another profile has.
      let moved: Array<{ userId: string }> = [];
      try {
        moved = await db
          .update(profiles)
          .set({ handle: to })
          .where(
            and(
              eq(profiles.userId, userId),
              notExists(
                db
                  .select({ h: handleRedirects.oldHandle })
                  .from(handleRedirects)
                  .where(and(eq(handleRedirects.oldHandle, to), ne(handleRedirects.userId, userId), gt(handleRedirects.expiresAt, now))),
              ),
            ),
          )
          .returning({ userId: profiles.userId });
      } catch (err) {
        if (!(err instanceof Error && /UNIQUE/i.test(err.message))) throw err;
      }
      if (moved.length === 0) {
        // The move did not happen: give the old link back by removing the reservation made in step 1.
        await db.delete(handleRedirects).where(and(eq(handleRedirects.oldHandle, from), eq(handleRedirects.userId, userId), eq(handleRedirects.expiresAt, redirectUntil)));
        return false;
      }
      // 3. One redirect per owner: drop their earlier ones, and an expired one left on the new link.
      await db
        .delete(handleRedirects)
        .where(or(and(eq(handleRedirects.userId, userId), ne(handleRedirects.oldHandle, from)), and(eq(handleRedirects.oldHandle, to), lte(handleRedirects.expiresAt, now))));
      return true;
    },
    async lastHandleChange(userId) {
      const row = await db.select({ until: max(handleRedirects.expiresAt) }).from(handleRedirects).where(eq(handleRedirects.userId, userId)).get();
      return row?.until == null ? null : row.until - HANDLE_REDIRECT_MS;
    },
  };
}

/** The current page link of whoever an old, unexpired link belongs to, or null. */
export async function findHandleRedirect(db: Db, oldHandle: string, now: number): Promise<string | null> {
  const row = await db
    .select({ handle: profiles.handle })
    .from(handleRedirects)
    .innerJoin(profiles, eq(profiles.userId, handleRedirects.userId))
    .where(and(eq(handleRedirects.oldHandle, oldHandle), gt(handleRedirects.expiresAt, now)))
    .get();
  return row?.handle ?? null;
}

export function d1NotesRepo(db: Db): NotesRepo {
  return {
    async setHidden(userId, contributionId, hidden) {
      // Only a chip-in to one of the owner's own goals changes; anything else matches no row.
      const updated = await db
        .update(contributions)
        .set({ noteHidden: hidden })
        .where(and(eq(contributions.id, contributionId), inArray(contributions.goalId, db.select({ id: goals.id }).from(goals).where(eq(goals.userId, userId)))))
        .returning({ id: contributions.id });
      return updated.length > 0;
    },
  };
}

export type OwnerChipIn = { id: string; name: string | null; note: string | null; noteHidden: boolean; amountCents: number; createdAt: number };

/** The latest paid chip-ins to any of the owner's goals, for the editor's supporters list. */
export async function listOwnerChipIns(db: Db, userId: string, limit = 20): Promise<OwnerChipIn[]> {
  return db
    .select({ id: contributions.id, name: contributions.supporterName, note: contributions.note, noteHidden: contributions.noteHidden, amountCents: contributions.amountCents, createdAt: contributions.createdAt })
    .from(contributions)
    .innerJoin(goals, eq(goals.id, contributions.goalId))
    .where(and(eq(goals.userId, userId), eq(contributions.status, "succeeded")))
    .orderBy(desc(contributions.createdAt))
    .limit(limit);
}
