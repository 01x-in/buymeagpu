import { beforeEach, describe, expect, it } from "vitest";
import { type AccountsRepo, chooseGoal, claimHandle, ensureUser, type GoalRow, type ProfileRow, type UserRow } from "./accounts";

/** In-memory stand-in for the D1 repository, with the same unique rules. */
function memoryRepo(gpuIds: string[] = ["rtx-5090", "rx-7900-xtx"]): AccountsRepo & { goals: GoalRow[]; redirects: Map<string, number> } {
  const users = new Map<string, UserRow>();
  const profiles = new Map<string, ProfileRow>();
  const goals: GoalRow[] = [];
  const redirects = new Map<string, number>();
  const prices: Record<string, number> = { "rtx-5090": 199_900, "rx-7900-xtx": 99_900 };
  return {
    goals,
    redirects,
    async isRedirecting(handle, now) { return (redirects.get(handle) ?? 0) > now; },
    async findUser(id) { return users.get(id) ?? null; },
    async createUser(row) { users.set(row.id, row); },
    async findProfileByUser(userId) { return profiles.get(userId) ?? null; },
    async findProfileByHandle(handle) { return [...profiles.values()].find((p) => p.handle === handle) ?? null; },
    async createProfile(row) {
      if (profiles.has(row.userId)) throw new Error("UNIQUE constraint failed: profiles.user_id");
      if ([...profiles.values()].some((p) => p.handle === row.handle)) throw new Error("UNIQUE constraint failed: profiles.handle");
      if ((redirects.get(row.handle) ?? 0) > row.createdAt) return false;
      profiles.set(row.userId, row);
      return true;
    },
    async findActiveGpu(gpuId) {
      return gpuIds.includes(gpuId) ? { id: gpuId, currentPriceCents: prices[gpuId] ?? 50_000 } : null;
    },
    async findActiveGoal(userId) { return goals.find((g) => g.userId === userId && g.status === "active") ?? null; },
    // Like D1: an upsert on the goal's id, and the partial unique index allows one active goal per user.
    async upsertActiveGoal(row) {
      const same = goals.findIndex((g) => g.id === row.id);
      if (same >= 0) { goals[same] = { ...goals[same]!, gpuId: row.gpuId, targetCents: row.targetCents }; return; }
      if (goals.some((g) => g.userId === row.userId && g.status === "active")) {
        throw new Error("UNIQUE constraint failed: index 'goals_one_active_per_user'");
      }
      goals.push(row);
    },
  };
}

const NOW = 1_797_000_000_000;
let repo: ReturnType<typeof memoryRepo>;

beforeEach(() => {
  repo = memoryRepo();
});

describe("ensureUser", () => {
  it("creates the user once and returns the same row after", async () => {
    const a = await ensureUser(repo, { id: "user_1", name: "Tina", avatarUrl: null, githubLogin: "tina" }, NOW);
    const b = await ensureUser(repo, { id: "user_1", name: "Other", avatarUrl: null, githubLogin: null }, NOW + 1);
    expect(a).toEqual(b);
    expect(b.name).toBe("Tina");
  });
});

describe("claimHandle", () => {
  beforeEach(async () => {
    await ensureUser(repo, { id: "user_1", name: "Tina", avatarUrl: null, githubLogin: null }, NOW);
    await ensureUser(repo, { id: "user_2", name: "Sam", avatarUrl: null, githubLogin: null }, NOW);
  });

  it("saves a valid, free handle, cleaned and lowercased", async () => {
    expect(await claimHandle(repo, "user_1", " Tina! ", NOW)).toEqual({ ok: true, handle: "tina" });
    expect(await repo.findProfileByUser("user_1")).toMatchObject({ handle: "tina" });
  });

  it("refuses empty, short and reserved handles", async () => {
    expect(await claimHandle(repo, "user_1", "", NOW)).toEqual({ ok: false, reason: "empty" });
    expect(await claimHandle(repo, "user_1", "ab", NOW)).toEqual({ ok: false, reason: "too-short" });
    expect(await claimHandle(repo, "user_1", "dashboard", NOW)).toEqual({ ok: false, reason: "reserved" });
    expect(await claimHandle(repo, "user_1", "sso-callback", NOW)).toEqual({ ok: false, reason: "reserved" });
  });

  it("refuses a handle someone else has", async () => {
    await claimHandle(repo, "user_2", "tina", NOW);
    expect(await claimHandle(repo, "user_1", "tina", NOW)).toEqual({ ok: false, reason: "taken" });
  });

  it("refuses a handle that still redirects to another page, until the redirect ends", async () => {
    repo.redirects.set("tina", NOW + 1000);
    expect(await claimHandle(repo, "user_1", "tina", NOW)).toEqual({ ok: false, reason: "taken" });
    expect(await claimHandle(repo, "user_1", "tina", NOW + 1001)).toEqual({ ok: true, handle: "tina" });
  });

  it("says taken when a handle move reserves the link after the redirect check passed", async () => {
    const racing: AccountsRepo = { ...repo, isRedirecting: async () => false };
    repo.redirects.set("tina", NOW + 1000);
    expect(await claimHandle(racing, "user_1", "tina", NOW)).toEqual({ ok: false, reason: "taken" });
    expect(await repo.findProfileByUser("user_1")).toBeNull();
  });

  it("says taken when the database's unique rule catches a race", async () => {
    const racing: AccountsRepo = { ...repo, findProfileByHandle: async () => null };
    await claimHandle(repo, "user_2", "tina", NOW);
    expect(await claimHandle(racing, "user_1", "tina", NOW)).toEqual({ ok: false, reason: "taken" });
  });

  it("refuses a second handle for the same person", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    expect(await claimHandle(repo, "user_1", "tina2", NOW)).toEqual({ ok: false, reason: "already-has-handle" });
  });

  it("says already-has-handle, not taken, when the same person's two claims race", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    // The second claim checked before the first one saved, so it never saw the profile.
    const racing: AccountsRepo = { ...repo, findProfileByUser: async () => null };
    expect(await claimHandle(racing, "user_1", "tina-two", NOW)).toEqual({ ok: false, reason: "already-has-handle" });
  });

  it("refuses a user that does not exist", async () => {
    expect(await claimHandle(repo, "user_x", "tina", NOW)).toEqual({ ok: false, reason: "no-user" });
  });
});

describe("chooseGoal", () => {
  beforeEach(async () => {
    await ensureUser(repo, { id: "user_1", name: "Tina", avatarUrl: null, githubLogin: null }, NOW);
  });

  it("needs a handle first", async () => {
    expect(await chooseGoal(repo, "user_1", "rtx-5090", NOW)).toEqual({ ok: false, reason: "no-handle" });
  });

  it("sets the goal to the card at today's price", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    expect(await chooseGoal(repo, "user_1", "rtx-5090", NOW)).toEqual({ ok: true, gpuId: "rtx-5090" });
    expect(repo.goals).toHaveLength(1);
    expect(repo.goals[0]).toMatchObject({ userId: "user_1", gpuId: "rtx-5090", targetCents: 199_900, raisedCents: 0, status: "active" });
  });

  it("changes the card but keeps what was raised", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    await chooseGoal(repo, "user_1", "rtx-5090", NOW);
    repo.goals[0] = { ...repo.goals[0]!, raisedCents: 12_400 };
    await chooseGoal(repo, "user_1", "rx-7900-xtx", NOW + 1);
    expect(repo.goals).toHaveLength(1);
    expect(repo.goals[0]).toMatchObject({ gpuId: "rx-7900-xtx", targetCents: 99_900, raisedCents: 12_400 });
  });

  it("updates the goal saved by a racing first submission instead of failing", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    await chooseGoal(repo, "user_1", "rtx-5090", NOW);
    // The second submission looked before the first one saved, so it tries to insert a second active goal.
    let first = true;
    const racing: AccountsRepo = {
      ...repo,
      findActiveGoal: async (userId) => (first ? ((first = false), null) : repo.findActiveGoal(userId)),
    };
    expect(await chooseGoal(racing, "user_1", "rx-7900-xtx", NOW + 1)).toEqual({ ok: true, gpuId: "rx-7900-xtx" });
    expect(repo.goals).toHaveLength(1);
    expect(repo.goals[0]).toMatchObject({ gpuId: "rx-7900-xtx", targetCents: 99_900 });
  });

  it("refuses a card that is not in the catalog", async () => {
    await claimHandle(repo, "user_1", "tina", NOW);
    expect(await chooseGoal(repo, "user_1", "voodoo-5", NOW)).toEqual({ ok: false, reason: "unknown-gpu" });
  });
});
