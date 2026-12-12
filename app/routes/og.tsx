import { GoogleFont, ImageResponse } from "@cf-wasm/og/workerd";
import { env } from "cloudflare:workers";
import { OG_HEIGHT, OG_WIDTH, OgCard } from "~/components/og-card";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { cleanHandle } from "~/lib/goal";
import { problem } from "~/lib/problem";
import type { Route } from "./+types/og";

const MAX_AGE_SECONDS = 600;

/** GET /og/:handle.png: the goal page's share image, cached at the edge for ten minutes. */
export async function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  const match = /^(.+)\.png$/i.exec(params.file);
  const handle = match?.[1] ? cleanHandle(match[1]) : "";
  if (!handle) return problem({ status: 404, title: "Not found", detail: "Share images live at /og/<handle>.png." });

  const cache = await caches.open("og");
  const key = new Request(new URL(`/og/${handle}.png`, request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const page = await d1PaymentsRepo(getDb(env.DB)).findGoalPage(handle);
  if (!page) return problem({ status: 404, title: "Not found", detail: `No goal page at buymeagpu.com/${handle}.` });

  const image = await ImageResponse.async(
    <OgCard handle={page.handle} gpuName={page.gpuName} raisedCents={page.raisedCents} targetCents={page.targetCents} />,
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      format: "png",
      fonts: [
        new GoogleFont("Outfit", { name: "Outfit", weight: 500 }),
        new GoogleFont("Outfit", { name: "Outfit", weight: 600 }),
        new GoogleFont("Outfit", { name: "Outfit", weight: 700 }),
        new GoogleFont("Outfit", { name: "Outfit", weight: 800 }),
      ],
      headers: { "cache-control": `public, max-age=${MAX_AGE_SECONDS}` },
    },
  );
  const res = new Response(image.body, image);
  await cache.put(key, res.clone());
  return res;
}
