import { env } from "cloudflare:workers";
import { redirect } from "react-router";
import { getDb } from "~/db/client";
import { d1AccountsRepo, d1IdentityRepo, d1NotesRepo, d1ProfilePagesRepo } from "~/db/repo.server";
import { ensureUser } from "~/server/accounts";
import { type EditorResponse, handleEditorRequest, type Identity } from "~/server/profile-editor";
import { loadProfilePage, type ProfilePageState } from "~/server/profile-pages";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/dashboard.page";

export type EditorLoaderData = { identity: Identity; page: ProfilePageState };

export function meta(): Route.MetaDescriptors {
  return [{ title: "Edit your page · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

/** Who may open the editor: signed in, with a page link. */
export function editorGate(person: { id: string } | null, identity: Identity | null): { ok: true } | { redirect: string } {
  if (!person) return { redirect: "/dashboard" };
  if (!identity) return { redirect: "/start" };
  return { ok: true };
}

/**
 * The editor talks to its action with JSON from this site only. A cross-site form cannot send JSON without
 * a preflight, and the Origin check refuses any other site outright.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const type = request.headers.get("content-type") ?? "";
  return origin === new URL(request.url).origin && type.split(";")[0]?.trim() === "application/json";
}

export function toResponse(res: EditorResponse): Response {
  return new Response(JSON.stringify(res.body), {
    status: res.status,
    headers: { "content-type": res.status === 200 ? "application/json" : "application/problem+json", "cache-control": "no-store" },
  });
}

export async function loader({ request }: Route.LoaderArgs): Promise<EditorLoaderData> {
  const person = await getSignedInPerson(request);
  const db = getDb(env.DB);
  if (person) await ensureUser(d1AccountsRepo(db), person, Date.now());
  const identity = person ? await d1IdentityRepo(db).find(person.id) : null;
  const gate = editorGate(person, identity);
  if ("redirect" in gate || !person || !identity) throw redirect("redirect" in gate ? gate.redirect : "/dashboard");
  return { identity, page: await loadProfilePage(d1ProfilePagesRepo(db), person.id) };
}

export async function action({ request }: Route.ActionArgs): Promise<Response> {
  if (!isSameOrigin(request)) {
    return toResponse({ status: 400, body: { type: "about:blank", title: "Bad request", status: 400, detail: "Send JSON from buymeagpu.com." } });
  }
  const person = await getSignedInPerson(request);
  if (!person) return toResponse({ status: 401, body: { type: "about:blank", title: "Signed out", status: 401, detail: "Log in again to save your page." } });
  const body: unknown = await request.json().catch(() => null);
  const db = getDb(env.DB);
  return toResponse(await handleEditorRequest({ pages: d1ProfilePagesRepo(db), identity: d1IdentityRepo(db), notes: d1NotesRepo(db) }, person.id, body, Date.now()));
}

export default function EditPage({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return (
    <main>
      <h1>Edit your page</h1>
      <p>buymeagpu.com/{loaderData.identity.handle}</p>
    </main>
  );
}
