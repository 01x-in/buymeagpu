import profileCss from "./profile.css?url";
import { KIT } from "./shared";

/** A route's `handle` that renders with the design kit instead of app.css (root.tsx reads it). */
export const KIT_ROUTE = { kit: true } as const;

export function isKitHandle(handle: unknown): boolean {
  return typeof handle === "object" && handle !== null && "kit" in handle && handle.kit === true;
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
