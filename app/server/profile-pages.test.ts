import { beforeEach, describe, expect, it } from "vitest";
import {
  discardDraft,
  loadProfilePage,
  type ProfilePageRow,
  type ProfilePagesRepo,
  publishDraft,
  readPublished,
  saveDraft,
} from "./profile-pages";

/** In-memory stand-in for the D1 repository, with the same version rule as its conditional update. */
function memoryRepo(): ProfilePagesRepo & { rows: Map<string, ProfilePageRow> } {
  const rows = new Map<string, ProfilePageRow>();
  return {
    rows,
    async find(userId) {
      const row = rows.get(userId);
      return row ? { ...row } : null;
    },
    async insert(row) {
      if (rows.has(row.userId)) return false;
      rows.set(row.userId, { ...row });
      return true;
    },
    async updateIfVersion(userId, expected, patch) {
      const row = rows.get(userId);
      if (!row || row.version !== expected) return false;
      rows.set(userId, { ...row, ...patch });
      return true;
    },
  };
}

const NOW = 1_797_000_000_000;
const doc = { role: "Engineer", lead: "I maintain an inference server for AMD cards." };
let repo: ReturnType<typeof memoryRepo>;

beforeEach(() => {
  repo = memoryRepo();
});

describe("loadProfilePage", () => {
  it("is empty at version 0 before the first save", async () => {
    expect(await loadProfilePage(repo, "user_1")).toEqual({ draft: null, published: null, version: 0, unpublished: false });
  });

  it("returns the draft, the published document and whether they differ", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    expect(await loadProfilePage(repo, "user_1")).toEqual({ draft: { ...doc, pronoun: "their" }, published: null, version: 1, unpublished: true });
    await publishDraft(repo, "user_1", 1, NOW);
    expect(await loadProfilePage(repo, "user_1")).toMatchObject({ published: { role: "Engineer" }, version: 2, unpublished: false });
  });
});

describe("saveDraft", () => {
  it("creates the page on the first save and moves the version on every save", async () => {
    expect(await saveDraft(repo, "user_1", 0, doc, NOW)).toEqual({ ok: true, version: 1 });
    expect(await saveDraft(repo, "user_1", 1, { ...doc, role: "Researcher" }, NOW + 1)).toEqual({ ok: true, version: 2 });
    expect(repo.rows.get("user_1")).toMatchObject({ version: 2, updatedAt: NOW + 1, publishedJson: null, schemaVersion: 1 });
  });

  it("stores the cleaned document, never the raw input", async () => {
    await saveDraft(repo, "user_1", 0, { ...doc, lead: "  Two   spaces  " }, NOW);
    expect(JSON.parse(repo.rows.get("user_1")?.draftJson ?? "{}")).toEqual({ ...doc, lead: "Two spaces", pronoun: "their" });
  });

  it("refuses a save based on an old version and says which version is current", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    await saveDraft(repo, "user_1", 1, doc, NOW);
    expect(await saveDraft(repo, "user_1", 1, { ...doc, role: "Other tab" }, NOW)).toEqual({ ok: false, reason: "conflict", version: 2 });
    expect(JSON.parse(repo.rows.get("user_1")?.draftJson ?? "{}").role).toBe("Engineer");
  });

  it("refuses a first save when another tab already created the page", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    expect(await saveDraft(repo, "user_1", 0, doc, NOW)).toEqual({ ok: false, reason: "conflict", version: 1 });
  });

  it("refuses an invalid document with its field errors and saves nothing", async () => {
    const result = await saveDraft(repo, "user_1", 0, { role: "Engineer" }, NOW);
    expect(result).toEqual({ ok: false, reason: "invalid", errors: { lead: "Fill in this field." } });
    expect(repo.rows.size).toBe(0);
  });

  it("keeps each owner's page apart", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    expect(await saveDraft(repo, "user_2", 0, { ...doc, role: "Student" }, NOW)).toEqual({ ok: true, version: 1 });
    expect((await loadProfilePage(repo, "user_1")).draft?.role).toBe("Engineer");
  });
});

describe("publishDraft", () => {
  it("copies the draft to published", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    expect(await publishDraft(repo, "user_1", 1, NOW + 5)).toEqual({ ok: true, version: 2 });
    expect(repo.rows.get("user_1")).toMatchObject({ publishedAt: NOW + 5, version: 2 });
    expect(repo.rows.get("user_1")?.publishedJson).toBe(repo.rows.get("user_1")?.draftJson);
  });

  it("refuses when there is no page yet", async () => {
    expect(await publishDraft(repo, "user_1", 0, NOW)).toEqual({ ok: false, reason: "no-page" });
  });

  it("refuses a stale version", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    await saveDraft(repo, "user_1", 1, doc, NOW);
    expect(await publishDraft(repo, "user_1", 1, NOW)).toEqual({ ok: false, reason: "conflict", version: 2 });
    expect(repo.rows.get("user_1")?.publishedJson).toBeNull();
  });
});

describe("discardDraft", () => {
  it("puts the published document back as the draft", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    await publishDraft(repo, "user_1", 1, NOW);
    await saveDraft(repo, "user_1", 2, { ...doc, role: "Changed" }, NOW);
    expect(await discardDraft(repo, "user_1", 3, NOW)).toEqual({ ok: true, version: 4 });
    expect((await loadProfilePage(repo, "user_1")).draft?.role).toBe("Engineer");
  });

  it("refuses when nothing was ever published", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    expect(await discardDraft(repo, "user_1", 1, NOW)).toEqual({ ok: false, reason: "nothing-published" });
  });

  it("refuses a stale version", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    await publishDraft(repo, "user_1", 1, NOW);
    expect(await discardDraft(repo, "user_1", 1, NOW)).toEqual({ ok: false, reason: "conflict", version: 2 });
  });
});

describe("readPublished", () => {
  it("reads a published document", async () => {
    await saveDraft(repo, "user_1", 0, doc, NOW);
    await publishDraft(repo, "user_1", 1, NOW);
    expect(readPublished(await repo.find("user_1"))?.role).toBe("Engineer");
  });

  it("shows nothing for a stored document that no longer passes the schema, rather than a broken page", () => {
    const row: ProfilePageRow = { userId: "u", draftJson: "{}", publishedJson: '{"role":"x"}', schemaVersion: 1, version: 1, updatedAt: NOW, publishedAt: NOW };
    expect(readPublished(row)).toBeNull();
    expect(readPublished(null)).toBeNull();
  });
});
