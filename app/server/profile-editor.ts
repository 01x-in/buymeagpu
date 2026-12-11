import { z } from "zod";
import type { Title } from "~/components/profile/shared";
import { validateHandle } from "~/lib/goal";
import { text } from "~/lib/profile-document";
import { discardDraft, type ProfilePagesRepo, publishDraft, saveDraft } from "./profile-pages";

/** An old page link keeps leading to its owner this long after a change, so badges and shared links work. */
export const HANDLE_REDIRECT_MS = 90 * 24 * 60 * 60 * 1000;

export const TITLES = ["Dr", "Prof", "Mr", "Mrs", "Ms", "Miss", "Mx"] as const satisfies readonly Title[];

/** The owner's page link and names, which live on profiles and users rather than in the document. */
export type Identity = { handle: string; title: Title | null; firstName: string | null; lastName: string | null };

export interface IdentityRepo {
  /** null when the user has not claimed a page link yet. */
  find(userId: string): Promise<Identity | null>;
  saveNames(userId: string, names: Omit<Identity, "handle">): Promise<void>;
  /** Who holds a handle now: a profile, or an old link still redirecting until its expiry. */
  ownerOf(handle: string, now: number): Promise<string | null>;
  /** Moves the user's page link and records the old one as a redirect; false when the new one was taken meanwhile. */
  moveHandle(userId: string, from: string, to: string, redirectUntil: number): Promise<boolean>;
}

export type EditorDeps = { pages: ProfilePagesRepo; identity: IdentityRepo };

/** An RFC 7807 problem, with the field errors or the current version the editor needs. */
export type EditorProblem = { type: "about:blank"; title: string; status: number; detail: string; errors?: Record<string, string>; version?: number };
export type EditorResponse = { status: 200; body: Record<string, unknown> } | { status: 400 | 401 | 404 | 409 | 422; body: EditorProblem };

const version = z.number().int().min(0);
const request = z.discriminatedUnion("intent", [
  z.strictObject({ intent: z.literal("save"), version, document: z.unknown() }),
  z.strictObject({ intent: z.literal("publish"), version }),
  z.strictObject({ intent: z.literal("discard"), version }),
  z.strictObject({ intent: z.literal("identity"), title: z.string().nullable(), firstName: z.string(), lastName: z.string(), handle: z.string() }),
]);

const names = z.strictObject({
  title: z.enum(TITLES, { error: "Pick one of the options." }).nullable(),
  firstName: text(20),
  lastName: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.union([z.literal(""), text(24)])),
});

const HANDLE_MESSAGES = {
  empty: "Write the page link you want after buymeagpu.com/, using letters, numbers, - or _.",
  "too-short": "Use at least 3 characters.",
  reserved: "That name is used by the site. Try another.",
  taken: "That page link is taken. Try another.",
} as const;

function problem(status: 400 | 404 | 409 | 422, title: string, detail: string, extra: Partial<EditorProblem> = {}): EditorResponse {
  return { status, body: { type: "about:blank", title, status, detail, ...extra } };
}

const conflict = (current: number): EditorResponse =>
  problem(409, "Changed in another tab", "This page was changed in another tab. Reload to see the latest.", { version: current });

/**
 * Handles one request from the profile editor for the signed-in owner. The owner always comes from the
 * session (`userId`), never from the body, which is refused if it names anything it should not.
 */
export async function handleEditorRequest(deps: EditorDeps, userId: string, body: unknown, now: number): Promise<EditorResponse> {
  const parsed = request.safeParse(body);
  if (!parsed.success) return problem(400, "Bad request", "The editor sent something this page does not understand.");
  const identity = await deps.identity.find(userId);
  if (!identity) return problem(409, "No page link yet", "Claim your page link first, at /start.");
  const req = parsed.data;
  switch (req.intent) {
    case "save": {
      const result = await saveDraft(deps.pages, userId, req.version, req.document, now);
      if (result.ok) return { status: 200, body: { version: result.version } };
      if (result.reason === "conflict") return conflict(result.version);
      return problem(422, "Some fields need a change", "Fix the fields marked below; nothing was saved.", { errors: result.errors });
    }
    case "publish": {
      const result = await publishDraft(deps.pages, userId, req.version, now);
      if (result.ok) return { status: 200, body: { version: result.version } };
      if (result.reason === "conflict") return conflict(result.version);
      return problem(404, "Nothing to publish", "Save your page once before publishing it.");
    }
    case "discard": {
      const result = await discardDraft(deps.pages, userId, req.version, now);
      if (result.ok) return { status: 200, body: { version: result.version } };
      if (result.reason === "conflict") return conflict(result.version);
      if (result.reason === "nothing-published") return problem(409, "Nothing published yet", "There is no published page to go back to.");
      return problem(404, "Nothing to discard", "Save your page once first.");
    }
    case "identity":
      return saveIdentity(deps.identity, userId, identity, req, now);
  }
}

async function saveIdentity(
  repo: IdentityRepo,
  userId: string,
  current: Identity,
  req: { title: string | null; firstName: string; lastName: string; handle: string },
  now: number,
): Promise<EditorResponse> {
  const errors: Record<string, string> = {};
  const checked = names.safeParse({ title: req.title, firstName: req.firstName, lastName: req.lastName }, {
    error: (issue) => (issue.code === "too_small" || (issue.code === "invalid_type" && issue.input === undefined) ? "Fill in this field." : issue.code === "too_big" ? `Keep this under ${Number(issue.maximum)} characters.` : undefined),
  });
  if (!checked.success) for (const issue of checked.error.issues) errors[issue.path.join(".")] ??= issue.message;

  const handle = validateHandle(req.handle);
  if (!handle.ok) errors.handle = HANDLE_MESSAGES[handle.reason];
  else if (handle.handle !== current.handle) {
    const owner = await repo.ownerOf(handle.handle, now);
    if (owner !== null && owner !== userId) errors.handle = HANDLE_MESSAGES.taken;
  }
  if (Object.keys(errors).length > 0 || !checked.success || !handle.ok) {
    return problem(422, "Some fields need a change", "Fix the fields marked below; nothing was saved.", { errors });
  }

  await repo.saveNames(userId, { title: checked.data.title, firstName: checked.data.firstName, lastName: checked.data.lastName || null });
  if (handle.handle !== current.handle && !(await repo.moveHandle(userId, current.handle, handle.handle, now + HANDLE_REDIRECT_MS))) {
    return problem(422, "Some fields need a change", "Fix the fields marked below; nothing was saved.", { errors: { handle: HANDLE_MESSAGES.taken } });
  }
  return { status: 200, body: { handle: handle.handle } };
}
