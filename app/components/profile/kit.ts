import profileCss from "./profile.css?url";
import { KIT } from "./shared";

/** Which stylesheets a route renders with: app.css, the design kit, or only its own (root.tsx reads it). */
export type PageStyles = "app" | "kit" | "own";

/** A route's `handle` for a page built with the design kit instead of app.css. */
export const KIT_ROUTE = { styles: "kit" } as const;

/** A route's `handle` for a page that links only its own stylesheet (the profile editor). */
export const OWN_STYLES_ROUTE = { styles: "own" } as const;

export function stylesOf(handle: unknown): PageStyles {
  if (typeof handle !== "object" || handle === null || !("styles" in handle)) return "app";
  return handle.styles === "kit" || handle.styles === "own" ? handle.styles : "app";
}

/** The attributes the kit reads on <html> (the dealt look of the profile pages). */
export const KIT_HTML_ATTRIBUTES = {
  "data-type": "software",
  "data-radius": "soft",
  "data-ground": "sage",
  "data-buttons": "solid",
  "data-motion": "",
} as const;

/** The kit's stylesheets in the order the kit's starter page links them, then the profile's own. */
export const KIT_STYLESHEETS = [
  "system.css",
  "ui/cards.css",
  "motion/motion.css",
  "backgrounds/backgrounds.css",
  "layout/layout.css",
  "icons/icon.css",
  "ui/base.css",
  "diagrams/diagram.css",
];

export function kitLinks(): Array<{ rel: string; href: string }> {
  return [...KIT_STYLESHEETS.map((f) => ({ rel: "stylesheet", href: `${KIT}/${f}` })), { rel: "stylesheet", href: profileCss }];
}
