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

export type BadgeLookup = {
  /** The handle's active goal, or null when it has none or no page. */
  goal(handle: string): Promise<BadgeGoal | null>;
  /** The current handle an old, unexpired link moved to, or null. */
  movedTo(handle: string): Promise<string | null>;
};

/**
 * The badge for a handle. A link changed in the last 90 days sends its old badge URL on to the new one, temporary
 * and uncached like the page redirect, so READMEs that embed the old badge keep showing the real goal.
 */
export async function badgeFor(lookup: BadgeLookup, handle: string): Promise<Response> {
  const goal = await lookup.goal(handle);
  if (goal) return badgeResponse(goal);
  const moved = await lookup.movedTo(handle);
  if (moved) return new Response(null, { status: 302, headers: { location: `/badge/${moved}.svg`, "cache-control": "no-store" } });
  return badgeResponse(null);
}
