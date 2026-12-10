import { type BadgeGoal, badgeSvg } from "~/lib/badge";
import { cleanHandle } from "~/lib/goal";

export const BADGE_MAX_AGE_SECONDS = 300;

/** "tina.svg" -> "tina"; null for anything else. */
export function badgeHandle(file: string): string | null {
  const match = /^(.+)\.svg$/i.exec(file);
  if (!match?.[1]) return null;
  const handle = cleanHandle(match[1]);
  return handle === "" ? null : handle;
}

/** Always 200: an unknown handle gets a "no goal yet" badge rather than a broken image in someone's README. */
export function badgeResponse(goal: BadgeGoal | null): Response {
  return new Response(badgeSvg(goal), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": `public, max-age=${BADGE_MAX_AGE_SECONDS}`,
    },
  });
}
