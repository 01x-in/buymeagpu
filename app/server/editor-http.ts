import type { EditorResponse, Identity } from "./profile-editor";

/** Who may open the editor: signed in, with a page link. */
export function editorGate(person: { id: string } | null, identity: Identity | null): { ok: true } | { redirect: string } {
  if (!person) return { redirect: "/dashboard" };
  if (!identity) return { redirect: "/start" };
  return { ok: true };
}

/**
 * The editor talks to its API with JSON from this site only. A cross-site form cannot send JSON without a
 * preflight, and the Origin check refuses any other site outright.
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
