import { and, desc, eq } from "drizzle-orm";
import type { AccountsRepo } from "~/server/accounts";
import type { Db } from "./client";
import { goals, gpus, profiles, users, type Gpu } from "./schema";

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

/** The catalog, most expensive first. */
export async function listActiveGpus(db: Db): Promise<Gpu[]> {
  return db.select().from(gpus).where(eq(gpus.active, true)).orderBy(desc(gpus.currentPriceCents));
}

export type DashboardData = {
  handle: string | null;
  goal: { gpuId: string; gpuName: string; targetCents: number; raisedCents: number } | null;
};

export async function getDashboardData(db: Db, userId: string): Promise<DashboardData> {
  const profile = await db.select({ handle: profiles.handle }).from(profiles).where(eq(profiles.userId, userId)).get();
  const goal = await db
    .select({ gpuId: goals.gpuId, gpuName: gpus.name, targetCents: goals.targetCents, raisedCents: goals.raisedCents })
    .from(goals)
    .innerJoin(gpus, eq(gpus.id, goals.gpuId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active")))
    .get();
  return { handle: profile?.handle ?? null, goal: goal ?? null };
}
