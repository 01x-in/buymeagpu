/** The README badge: "buy me a GPU | RTX 5090 · 62%". Plain SVG text, so it renders on GitHub without fonts or scripts. */

const BRAND = "buy me a GPU";
const CHAR_WIDTH = 6.6; // average width of an 11px Verdana character, as shields.io sizes its badges
const PAD = 8;
const ICON = 18;
const HEIGHT = 20;

export type BadgeGoal = { gpuName: string; raisedCents: number; targetCents: number };

export function shortGpuName(name: string): string {
  return name.replace(/^(GeForce|Radeon)\s+/, "");
}

/** Whole percent funded, rounded down and kept between 0 and 100. */
export function fundedPercent(raisedCents: number, targetCents: number): number {
  if (targetCents <= 0 || raisedCents <= 0) return 0;
  return Math.min(100, Math.floor((raisedCents / targetCents) * 100));
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textWidth(text: string): number {
  return Math.ceil(text.length * CHAR_WIDTH);
}

export function badgeSvg(goal: BadgeGoal | null): string {
  const right = goal ? `${shortGpuName(goal.gpuName)} · ${fundedPercent(goal.raisedCents, goal.targetCents)}%` : "no goal yet";
  const title = goal
    ? `Buy me a GPU: ${shortGpuName(goal.gpuName)}, ${fundedPercent(goal.raisedCents, goal.targetCents)}% funded`
    : "Buy me a GPU: no goal yet";
  const leftW = PAD + ICON + textWidth(BRAND) + PAD;
  const rightW = PAD + textWidth(right) + PAD;
  const width = leftW + rightW;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<clipPath id="r"><rect width="${width}" height="${HEIGHT}" rx="3"/></clipPath>` +
    `<g clip-path="url(#r)"><rect width="${leftW}" height="${HEIGHT}" fill="#333"/><rect x="${leftW}" width="${rightW}" height="${HEIGHT}" fill="#76b900"/></g>` +
    // the two-fan GPU mark, 14px
    `<g transform="translate(${PAD - 1} 3) scale(.35)"><rect x="3" y="9" width="34" height="20" rx="4" fill="#0b0b0b"/>` +
    `<circle cx="14" cy="19" r="6" fill="#76b900"/><circle cx="27" cy="19" r="6" fill="#76b900"/><rect x="10" y="29" width="20" height="4" rx="1" fill="#76b900"/></g>` +
    `<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="11">` +
    `<text x="${PAD + ICON}" y="14" fill="#fff">${esc(BRAND)}</text>` +
    `<text x="${leftW + PAD}" y="14" fill="#0b0b0b">${esc(right)}</text>` +
    `</g></svg>`
  );
}
