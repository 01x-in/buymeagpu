import { SITE_ORIGIN } from "./goal";

export type AuthLinks = { github: string; google: string };

/** Sign-in links for the dialog; a claimed handle travels with them. */
export function authLinks(handle: string): AuthLinks {
  const start = `${SITE_ORIGIN}/start`;
  const h = handle ? `handle=${encodeURIComponent(handle)}` : "";
  return {
    github: h ? `${start}?${h}` : start,
    google: `${start}?provider=google${h ? `&${h}` : ""}`,
  };
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}
