import { env } from "cloudflare:workers";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { problem } from "~/lib/problem";
import { badgeHandle, badgeResponse } from "~/server/badge-response";
import type { Route } from "./+types/badge";

/** GET /badge/:handle.svg, cached at the edge for five minutes. */
export async function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  const handle = badgeHandle(params.file);
  if (!handle) return problem({ status: 404, title: "Not found", detail: "Badges live at /badge/<handle>.svg." });

  const cache = await caches.open("badges");
  const key = new Request(new URL(`/badge/${handle}.svg`, request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const page = await d1PaymentsRepo(getDb(env.DB)).findGoalPage(handle);
  const res = badgeResponse(page ? { gpuName: page.gpuName, raisedCents: page.raisedCents, targetCents: page.targetCents } : null);
  await cache.put(key, res.clone());
  return res;
}
