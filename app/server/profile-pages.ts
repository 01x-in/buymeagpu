import { type ProfileDocument, parseProfileDocument, PROFILE_DOCUMENT_MAX_BYTES, profileDocumentFromJson } from "~/lib/profile-document";

/** Bumped when the document's shape changes in a way that needs old documents rewritten. */
export const PROFILE_SCHEMA_VERSION = 1;

export type ProfilePageRow = {
  userId: string;
  draftJson: string;
  publishedJson: string | null;
  schemaVersion: number;
  version: number;
  updatedAt: number;
  publishedAt: number | null;
};

/** Storage the profile page logic needs; D1 in production, memory in tests. */
export interface ProfilePagesRepo {
  find(userId: string): Promise<ProfilePageRow | null>;
  /** Inserts the first row; false when the owner already has one. */
  insert(row: ProfilePageRow): Promise<boolean>;
  /** Updates only while the stored version is still `expected`; false when it moved on (another tab saved). */
  updateIfVersion(userId: string, expected: number, patch: Partial<Omit<ProfilePageRow, "userId">>): Promise<boolean>;
}

export type ProfilePageState = { draft: ProfileDocument | null; published: ProfileDocument | null; version: number; unpublished: boolean };

export type Conflict = { ok: false; reason: "conflict"; version: number };
export type SaveResult = { ok: true; version: number } | Conflict | { ok: false; reason: "invalid"; errors: Record<string, string> };
export type PublishResult = { ok: true; version: number } | Conflict | { ok: false; reason: "no-page" };
export type DiscardResult = { ok: true; version: number } | Conflict | { ok: false; reason: "no-page" | "nothing-published" };

function readJson(json: string | null): ProfileDocument | null {
  if (json === null) return null;
  const result = profileDocumentFromJson(json);
  return result.ok ? result.data : null;
}

/** The published document of a row, or null; a stored document that no longer passes the schema shows nothing. */
export function readPublished(row: ProfilePageRow | null): ProfileDocument | null {
  return row ? readJson(row.publishedJson) : null;
}

/** What the editor opens with. Version 0 means no page has been saved yet. */
export async function loadProfilePage(repo: ProfilePagesRepo, userId: string): Promise<ProfilePageState> {
  const row = await repo.find(userId);
  if (!row) return { draft: null, published: null, version: 0, unpublished: false };
  return { draft: readJson(row.draftJson), published: readJson(row.publishedJson), version: row.version, unpublished: row.draftJson !== row.publishedJson };
}

async function conflict(repo: ProfilePagesRepo, userId: string): Promise<Conflict> {
  return { ok: false, reason: "conflict", version: (await repo.find(userId))?.version ?? 0 };
}

/** Saves the editor's draft, checked by the schema, if nobody saved since `baseVersion`. */
export async function saveDraft(repo: ProfilePagesRepo, userId: string, baseVersion: number, input: unknown, now: number): Promise<SaveResult> {
  const parsed = parseProfileDocument(input);
  if (!parsed.ok) return { ok: false, reason: "invalid", errors: parsed.errors };
  const draftJson = JSON.stringify(parsed.data);
  if (new TextEncoder().encode(draftJson).byteLength > PROFILE_DOCUMENT_MAX_BYTES) {
    return { ok: false, reason: "invalid", errors: { "(document)": "This page is too large to save." } };
  }
  if (baseVersion === 0) {
    const row: ProfilePageRow = { userId, draftJson, publishedJson: null, schemaVersion: PROFILE_SCHEMA_VERSION, version: 1, updatedAt: now, publishedAt: null };
    return (await repo.insert(row)) ? { ok: true, version: 1 } : conflict(repo, userId);
  }
  const next = baseVersion + 1;
  const saved = await repo.updateIfVersion(userId, baseVersion, { draftJson, schemaVersion: PROFILE_SCHEMA_VERSION, version: next, updatedAt: now });
  return saved ? { ok: true, version: next } : conflict(repo, userId);
}

/** Makes the saved draft the public page. */
export async function publishDraft(repo: ProfilePagesRepo, userId: string, baseVersion: number, now: number): Promise<PublishResult> {
  const row = await repo.find(userId);
  if (!row) return { ok: false, reason: "no-page" };
  if (row.version !== baseVersion) return { ok: false, reason: "conflict", version: row.version };
  const next = baseVersion + 1;
  const done = await repo.updateIfVersion(userId, baseVersion, { publishedJson: row.draftJson, publishedAt: now, version: next, updatedAt: now });
  return done ? { ok: true, version: next } : conflict(repo, userId);
}

/** Throws away the draft's changes: the published document becomes the draft again. */
export async function discardDraft(repo: ProfilePagesRepo, userId: string, baseVersion: number, now: number): Promise<DiscardResult> {
  const row = await repo.find(userId);
  if (!row) return { ok: false, reason: "no-page" };
  if (row.publishedJson === null) return { ok: false, reason: "nothing-published" };
  if (row.version !== baseVersion) return { ok: false, reason: "conflict", version: row.version };
  const next = baseVersion + 1;
  const done = await repo.updateIfVersion(userId, baseVersion, { draftJson: row.publishedJson, version: next, updatedAt: now });
  return done ? { ok: true, version: next } : conflict(repo, userId);
}
