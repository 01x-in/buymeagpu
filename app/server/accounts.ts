import { validateHandle } from "~/lib/goal";

export type UserRow = { id: string; githubLogin: string | null; name: string; avatarUrl: string | null; createdAt: number };
export type ProfileRow = { userId: string; handle: string; createdAt: number };
export type GoalRow = {
  id: string;
  userId: string;
  gpuId: string;
  targetCents: number;
  raisedCents: number;
  status: "active" | "funded" | "closed";
  createdAt: number;
  fundedAt: number | null;
};
export type ActiveGpu = { id: string; currentPriceCents: number };

/** Storage the account logic needs; D1 in production, memory in tests. */
export interface AccountsRepo {
  findUser(id: string): Promise<UserRow | null>;
  createUser(row: UserRow): Promise<void>;
  findProfileByUser(userId: string): Promise<ProfileRow | null>;
  findProfileByHandle(handle: string): Promise<ProfileRow | null>;
  /** An old page link that still redirects to its owner's new one cannot be claimed until it expires. */
  isRedirecting(handle: string, now: number): Promise<boolean>;
  /**
   * Must throw when the handle is already taken (the database's unique rule). Returns false, inserting nothing, when an
   * unexpired redirect holds the handle at `row.createdAt`: checked in the insert itself, so a handle move can't race it.
   */
  createProfile(row: ProfileRow): Promise<boolean>;
  findActiveGpu(gpuId: string): Promise<ActiveGpu | null>;
  findActiveGoal(userId: string): Promise<GoalRow | null>;
  upsertActiveGoal(row: GoalRow): Promise<void>;
}

export type SignedInPerson = { id: string; name: string; avatarUrl: string | null; githubLogin: string | null };

export type ClaimResult =
  | { ok: true; handle: string }
  | { ok: false; reason: "empty" | "too-short" | "reserved" | "taken" | "already-has-handle" | "no-user" };

export type GoalResult = { ok: true; gpuId: string } | { ok: false; reason: "no-handle" | "unknown-gpu" };

/** The users row for a signed-in person, created on first visit. */
export async function ensureUser(repo: AccountsRepo, person: SignedInPerson, now: number): Promise<UserRow> {
  const existing = await repo.findUser(person.id);
  if (existing) return existing;
  const row: UserRow = { ...person, createdAt: now };
  await repo.createUser(row);
  return row;
}

export async function claimHandle(repo: AccountsRepo, userId: string, input: string, now: number): Promise<ClaimResult> {
  const check = validateHandle(input);
  if (!check.ok) return check;
  if (!(await repo.findUser(userId))) return { ok: false, reason: "no-user" };
  if (await repo.findProfileByUser(userId)) return { ok: false, reason: "already-has-handle" };
  if (await repo.findProfileByHandle(check.handle)) return { ok: false, reason: "taken" };
  if (await repo.isRedirecting(check.handle, now)) return { ok: false, reason: "taken" };
  try {
    if (!(await repo.createProfile({ userId, handle: check.handle, createdAt: now }))) return { ok: false, reason: "taken" };
  } catch (err) {
    if (err instanceof Error && /UNIQUE/i.test(err.message)) {
      // The user_id rule means this person's other claim saved first; the handle rule means someone else has it.
      return { ok: false, reason: /profiles\.user_id/.test(err.message) ? "already-has-handle" : "taken" };
    }
    throw err;
  }
  return { ok: true, handle: check.handle };
}

/** Set or change the goal card. The target follows today's price; money already raised stays. */
export async function chooseGoal(repo: AccountsRepo, userId: string, gpuId: string, now: number): Promise<GoalResult> {
  if (!(await repo.findProfileByUser(userId))) return { ok: false, reason: "no-handle" };
  const gpu = await repo.findActiveGpu(gpuId);
  if (!gpu) return { ok: false, reason: "unknown-gpu" };
  const current = await repo.findActiveGoal(userId);
  const row: GoalRow = current
    ? { ...current, gpuId: gpu.id, targetCents: gpu.currentPriceCents }
    : {
        id: crypto.randomUUID(),
        userId,
        gpuId: gpu.id,
        targetCents: gpu.currentPriceCents,
        raisedCents: 0,
        status: "active",
        createdAt: now,
        fundedAt: null,
      };
  try {
    await repo.upsertActiveGoal(row);
  } catch (err) {
    // Another submission saved this person's first goal after we looked: update that one instead.
    if (current || !(err instanceof Error) || !/UNIQUE/i.test(err.message)) throw err;
    const saved = await repo.findActiveGoal(userId);
    if (!saved) throw err;
    await repo.upsertActiveGoal({ ...saved, gpuId: gpu.id, targetCents: gpu.currentPriceCents });
  }
  return { ok: true, gpuId: gpu.id };
}
