import { env } from "cloudflare:workers";
import { getDb } from "~/db/client";
import { d1PaymentsRepo, findHandleRedirect } from "~/db/repo.server";
import { problem } from "~/lib/problem";
import { badgeFor, badgeHandle } from "~/server/badge-response";
import type { Route } from "./+types/badge";

/** GET /badge/:handle.svg, cached at the edge for five minutes. */
export async function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  const handle = badgeHandle(params.file);
  if (!handle) return problem({ status: 404, title: "Not found", detail: "Badges live at /badge/<handle>.svg." });

  const cache = await caches.open("badges");
  const key = new Request(new URL(`/badge/${handle}.svg`, request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const db = getDb(env.DB);
  const res = await badgeFor(
    {
      goal: async (h) => {
        const page = await d1PaymentsRepo(db).findGoalPage(h);
        return page ? { gpuName: page.gpuName, raisedCents: page.raisedCents, targetCents: page.targetCents } : null;
      },
      movedTo: (h) => findHandleRedirect(db, h, Date.now()),
    },
    handle,
  );
  // Only badges are cached: a redirect ends after 90 days, and the old link may then belong to someone else.
  if (res.status === 200) await cache.put(key, res.clone());
  return res;
}
