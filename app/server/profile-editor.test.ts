import { beforeEach, describe, expect, it } from "vitest";
import { type EditorDeps, handleEditorRequest, HANDLE_REDIRECT_MS, type IdentityRepo, type Identity } from "./profile-editor";
import type { ProfilePageRow } from "./profile-pages";

const NOW = 1_797_000_000_000;
const doc = { role: "Engineer", lead: "I maintain an inference server for AMD cards." };

/** Memory repos with the same rules as D1: one page per owner, one owner per handle, the version check. */
function memoryDeps(): EditorDeps & { rows: Map<string, ProfilePageRow>; identities: Map<string, Identity>; redirects: Map<string, { userId: string; expiresAt: number }> } {
  const rows = new Map<string, ProfilePageRow>();
  const identities = new Map<string, Identity>([
    ["user_1", { handle: "tina", title: null, firstName: null, lastName: null }],
    ["user_2", { handle: "sam", title: null, firstName: "Sam", lastName: null }],
  ]);
  const redirects = new Map<string, { userId: string; expiresAt: number }>();
  const identity: IdentityRepo = {
    async find(userId) { return identities.get(userId) ?? null; },
    async saveNames(userId, names) {
      const current = identities.get(userId);
      if (current) identities.set(userId, { ...current, ...names });
    },
    async ownerOf(handle, now) {
      for (const [userId, i] of identities) if (i.handle === handle) return userId;
      const r = redirects.get(handle);
      return r && r.expiresAt > now ? r.userId : null;
    },
    async moveHandle(userId, from, to, redirectUntil) {
      if ([...identities.entries()].some(([id, i]) => i.handle === to && id !== userId)) return false;
      const current = identities.get(userId);
      if (!current) return false;
      identities.set(userId, { ...current, handle: to });
      redirects.delete(to);
      redirects.set(from, { userId, expiresAt: redirectUntil });
      return true;
    },
  };
  return {
    rows,
    identities,
    redirects,
    identity,
    pages: {
      async find(userId) { const r = rows.get(userId); return r ? { ...r } : null; },
      async insert(row) { if (rows.has(row.userId)) return false; rows.set(row.userId, { ...row }); return true; },
      async updateIfVersion(userId, expected, patch) {
        const r = rows.get(userId);
        if (!r || r.version !== expected) return false;
        rows.set(userId, { ...r, ...patch });
        return true;
      },
    },
  };
}

let deps: ReturnType<typeof memoryDeps>;
beforeEach(() => {
  deps = memoryDeps();
});

describe("requests", () => {
  it("refuses a body it does not understand", async () => {
    const res = await handleEditorRequest(deps, "user_1", { intent: "delete-everything" }, NOW);
    expect(res).toMatchObject({ status: 400, body: { title: "Bad request", status: 400 } });
  });

  it("refuses a body that names a user, since the session decides whose page it is", async () => {
    const res = await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc, userId: "user_2" }, NOW);
    expect(res.status).toBe(400);
    expect(deps.rows.size).toBe(0);
  });

  it("refuses an owner with no page link yet", async () => {
    const res = await handleEditorRequest(deps, "user_9", { intent: "save", version: 0, document: doc }, NOW);
    expect(res).toMatchObject({ status: 409, body: { title: "No page link yet" } });
  });
});

describe("save", () => {
  it("saves the draft and returns the new version", async () => {
    expect(await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc }, NOW)).toEqual({ status: 200, body: { version: 1 } });
  });

  it("answers a stale version with 409 and the current version", async () => {
    await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc }, NOW);
    const res = await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc }, NOW);
    expect(res).toMatchObject({ status: 409, body: { title: "Changed in another tab", version: 1 } });
  });

  it("answers an invalid document with 422 and an error per field", async () => {
    const res = await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: { role: "Engineer" } }, NOW);
    expect(res).toMatchObject({ status: 422, body: { errors: { lead: "Fill in this field." } } });
  });

  it("writes only the signed-in owner's page", async () => {
    await handleEditorRequest(deps, "user_2", { intent: "save", version: 0, document: doc }, NOW);
    expect([...deps.rows.keys()]).toEqual(["user_2"]);
  });
});

describe("publish and discard", () => {
  it("publishes the saved draft", async () => {
    await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc }, NOW);
    expect(await handleEditorRequest(deps, "user_1", { intent: "publish", version: 1 }, NOW)).toEqual({ status: 200, body: { version: 2 } });
    expect(deps.rows.get("user_1")?.publishedJson).not.toBeNull();
  });

  it("has nothing to publish before the first save", async () => {
    expect(await handleEditorRequest(deps, "user_1", { intent: "publish", version: 0 }, NOW)).toMatchObject({ status: 404 });
  });

  it("cannot discard before anything was published", async () => {
    await handleEditorRequest(deps, "user_1", { intent: "save", version: 0, document: doc }, NOW);
    expect(await handleEditorRequest(deps, "user_1", { intent: "discard", version: 1 }, NOW)).toMatchObject({ status: 409, body: { title: "Nothing published yet" } });
  });
});

describe("identity: title, names and the page link", () => {
  const identity = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ intent: "identity", title: "Dr", firstName: "Tina", lastName: "Tensor", handle: "tina", ...over });

  it("saves the title and the names", async () => {
    expect(await handleEditorRequest(deps, "user_1", identity(), NOW)).toEqual({ status: 200, body: { handle: "tina" } });
    expect(deps.identities.get("user_1")).toEqual({ handle: "tina", title: "Dr", firstName: "Tina", lastName: "Tensor" });
  });

  it("allows no title and no last name", async () => {
    await handleEditorRequest(deps, "user_1", identity({ title: null, lastName: "" }), NOW);
    expect(deps.identities.get("user_1")).toMatchObject({ title: null, lastName: null });
  });

  it("needs a first name and a known title", async () => {
    const res = await handleEditorRequest(deps, "user_1", identity({ firstName: " ", title: "Sir" }), NOW);
    expect(res).toMatchObject({ status: 422, body: { errors: { firstName: "Fill in this field.", title: "Pick one of the options." } } });
  });

  it("moves the page link and keeps the old one pointing here for 90 days", async () => {
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "Tina-ML" }), NOW)).toEqual({ status: 200, body: { handle: "tina-ml" } });
    expect(deps.identities.get("user_1")?.handle).toBe("tina-ml");
    expect(deps.redirects.get("tina")).toEqual({ userId: "user_1", expiresAt: NOW + HANDLE_REDIRECT_MS });
    expect(HANDLE_REDIRECT_MS).toBe(90 * 24 * 60 * 60 * 1000);
  });

  it("refuses a link someone else has, or still holds as a redirect", async () => {
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "sam" }), NOW)).toMatchObject({ status: 422, body: { errors: { handle: "That page link is taken. Try another." } } });
    await handleEditorRequest(deps, "user_2", { intent: "identity", title: null, firstName: "Sam", lastName: "", handle: "sam-new" }, NOW);
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "sam" }), NOW)).toMatchObject({ status: 422 });
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "sam" }), NOW + HANDLE_REDIRECT_MS + 1)).toMatchObject({ status: 200 });
  });

  it("lets an owner take back their own old link", async () => {
    await handleEditorRequest(deps, "user_1", identity({ handle: "tina-ml" }), NOW);
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "tina" }), NOW)).toMatchObject({ status: 200, body: { handle: "tina" } });
  });

  it("refuses reserved and too-short links in the words of the start page", async () => {
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "dashboard" }), NOW)).toMatchObject({ status: 422, body: { errors: { handle: "That name is used by the site. Try another." } } });
    expect(await handleEditorRequest(deps, "user_1", identity({ handle: "ab" }), NOW)).toMatchObject({ status: 422, body: { errors: { handle: "Use at least 3 characters." } } });
  });
});
