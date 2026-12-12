import { env } from "cloudflare:workers";
import { getDb } from "~/db/client";
import { d1IdentityRepo, d1NotesRepo, d1ProfilePagesRepo } from "~/db/repo.server";
import { isSameOrigin, toResponse } from "~/server/editor-http";
import { handleEditorRequest } from "~/server/profile-editor";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/dashboard.page.api";

/** The profile editor's JSON API: save, publish, discard, identity and hiding a note (profile-editor.ts). */
export async function action({ request }: Route.ActionArgs): Promise<Response> {
  if (!isSameOrigin(request)) {
    return toResponse({ status: 400, body: { type: "about:blank", title: "Bad request", status: 400, detail: "Send JSON from buymeagpu.com." } });
  }
  const person = await getSignedInPerson(request);
  if (!person) return toResponse({ status: 401, body: { type: "about:blank", title: "Signed out", status: 401, detail: "Log in again to save your page." } });
  const body: unknown = await request.json().catch(() => null);
  const db = getDb(env.DB);
  const deps = { pages: d1ProfilePagesRepo(db), identity: d1IdentityRepo(db), notes: d1NotesRepo(db) };
  return toResponse(await handleEditorRequest(deps, person.id, body, Date.now()));
}

export function loader(): Response {
  return toResponse({ status: 404, body: { type: "about:blank", title: "Not found", status: 404, detail: "The editor sends its changes here with POST." } });
}
