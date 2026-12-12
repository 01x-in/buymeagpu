export const SITE_ORIGIN = "https://buymeagpu.com";

const HANDLE_MAX = 30;
const HANDLE_MIN = 3;

/** Paths that can never be a handle, because routes or brand words use them. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  "about", "admin", "api", "app", "assets", "badge", "catalog", "dashboard",
  "faq", "healthz", "help", "login", "logout", "og", "privacy", "settings",
  "signin", "signup", "sso-callback", "start", "static", "support", "terms", "verify", "www",
]);

export type HandleCheck =
  | { ok: true; handle: string }
  | { ok: false; reason: "empty" | "too-short" | "reserved" };

export type BadgeFormat = "md" | "html";

/** Lowercase, keep a-z 0-9 - _, at most 30 characters. */
export function cleanHandle(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, HANDLE_MAX);
}

export function validateHandle(input: string): HandleCheck {
  const handle = cleanHandle(input);
  if (handle.length === 0) return { ok: false, reason: "empty" };
  if (handle.length < HANDLE_MIN) return { ok: false, reason: "too-short" };
  if (RESERVED_HANDLES.has(handle)) return { ok: false, reason: "reserved" };
  return { ok: true, handle };
}

/** Whole dollars without cents ("$1,999"), else two decimals ("$25.50"). */
export function formatUsd(cents: number): string {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

/** "$25 covers 1.3% of the card"; empty when there is nothing to show. */
export function coversLabel(amountCents: number, priceCents: number): string {
  if (amountCents <= 0 || priceCents <= 0) return "";
  const amount = formatUsd(amountCents);
  if (amountCents >= priceCents) return `${amount} covers the whole card`;
  const pct = (amountCents / priceCents) * 100;
  const shown = pct < 10 ? pct.toFixed(1).replace(/\.0$/, "") : String(Math.round(pct));
  return `${amount} covers ${shown}% of the card`;
}

export type CustomAmount = { ok: true; dollars: number | null } | { ok: false; message: string };

/** The chip-in box's "Other $" field. Whole dollars only: "12.50" is refused, never read as 1250. */
export function customAmount(raw: string): CustomAmount {
  const text = raw.trim();
  if (text === "") return { ok: true, dollars: null };
  if (!/^\d+$/.test(text)) return { ok: false, message: "Use whole dollars, like 12." };
  const dollars = Number.parseInt(text, 10);
  if (dollars < 1 || dollars > 10_000) return { ok: false, message: "Choose an amount from $1 to $10,000." };
  return { ok: true, dollars };
}

export function badgeSnippet(format: BadgeFormat, handle: string): string {
  const h = handle || "yourname";
  const page = `${SITE_ORIGIN}/${h}`;
  const img = `${SITE_ORIGIN}/badge/${h}.svg`;
  return format === "md"
    ? `[![Buy me a GPU](${img})](${page})`
    : `<a href="${page}"><img src="${img}" alt="Buy me a GPU"></a>`;
}
