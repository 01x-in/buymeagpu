import { type ProfileDocument, parseProfileDocument } from "./profile-document";

/**
 * How the editor and its preview (an iframe on /dashboard/page/preview) talk. Both are this site, so the
 * editor hands the draft over in sessionStorage and reloads the frame, which draws the real page from it;
 * the frame then runs the kit's scripts on a page that never changes under them. Which section to show
 * comes by postMessage, checked for the origin and the window it came from.
 */
export const PREVIEW_KEY = "bmag-preview-draft";
export const SCROLL_MESSAGE = "bmag-preview-scroll";

/** The sections the preview may scroll to: the page's own ids. */
export const PREVIEW_TARGETS = ["top", "work", "statement", "plan", "chip-in", "papers"] as const;

export type PreviewIdentity = { handle: string; title: string | null; firstName: string | null; lastName: string | null };

type Store = Pick<Storage, "getItem" | "setItem">;

export function writePreviewDraft(store: Store, draft: unknown, identity: PreviewIdentity): void {
  store.setItem(PREVIEW_KEY, JSON.stringify({ draft, identity }));
}

function isIdentity(v: unknown): v is PreviewIdentity {
  if (typeof v !== "object" || v === null) return false;
  const o = Object.fromEntries(Object.entries(v));
  const optional = (x: unknown): boolean => x === null || typeof x === "string";
  return typeof o.handle === "string" && optional(o.title) && optional(o.firstName) && optional(o.lastName);
}

/** The draft typed in this tab when it passes the schema, else the saved document; and the typed names. */
export function readPreviewDraft(store: Store, saved: ProfileDocument | null): { doc: ProfileDocument | null; identity: PreviewIdentity | null } {
  const raw = store.getItem(PREVIEW_KEY);
  if (!raw) return { doc: saved, identity: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { doc: saved, identity: null };
  }
  if (typeof parsed !== "object" || parsed === null) return { doc: saved, identity: null };
  const o = Object.fromEntries(Object.entries(parsed));
  const draft = parseProfileDocument(o.draft);
  return { doc: draft.ok ? draft.data : saved, identity: isIdentity(o.identity) ? o.identity : null };
}

type MessageLike = { origin: string; source: unknown; data: unknown };

/** The section a scroll message asks for, if it came from this site's editor (the frame's parent), else null. */
export function acceptsScrollMessage(event: MessageLike, ownOrigin: string, parent: unknown): string | null {
  if (event.origin !== ownOrigin || event.source !== parent) return null;
  if (typeof event.data !== "object" || event.data === null) return null;
  const d = Object.fromEntries(Object.entries(event.data));
  if (d.type !== SCROLL_MESSAGE || typeof d.target !== "string") return null;
  return (PREVIEW_TARGETS as readonly string[]).includes(d.target) ? d.target : null;
}
