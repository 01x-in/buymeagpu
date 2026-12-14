import type { AccountSource } from "~/lib/profile-document";

/** Where the design kit's static files are served (public/kit). */
export const KIT = "/kit";

export type Maker = "nvidia" | "amd" | "intel";
export type Title = "Dr" | "Prof" | "Mr" | "Mrs" | "Ms" | "Miss" | "Mx";
export type Pronoun = "their" | "his" | "her";

/** Who the page belongs to: the page link and the names live on profiles and users, not in the document. */
export type ProfilePerson = { handle: string; title: Title | null; firstName: string; lastName: string | null };

/** The active goal, from goals and gpus. `supporters` counts paid chip-ins. */
export type ProfileGoal = {
  gpuName: string;
  maker: Maker;
  vramGb: number;
  targetCents: number;
  raisedCents: number;
  supporters: number;
};

/** One of the latest paid chip-ins; a hidden note arrives as null. */
export type ProfileChipIn = { name: string | null; note: string | null; amountCents: number };

type IconInfo = { file: string; name: string; shape: string };

/** The real icon of each service, as the kit's icon resolver wrote it into public/kit/icons. */
export const ICONS: Record<AccountSource | "pytorch" | Maker | "stripe", IconInfo | null> = {
  github: { file: "github.svg", name: "GitHub", shape: "ic-ink" },
  "hugging-face": { file: "hugging-face.svg", name: "Hugging Face", shape: "" },
  kaggle: { file: "kaggle.svg", name: "Kaggle", shape: "ic-wide" },
  arxiv: { file: "arxiv.svg", name: "arXiv", shape: "ic-tall" },
  googlescholar: { file: "googlescholar.svg", name: "Google Scholar", shape: "" },
  orcid: { file: "orcid.svg", name: "ORCID", shape: "" },
  linkedin: { file: "linkedin.svg", name: "LinkedIn", shape: "" },
  wandb: { file: "wandb.svg", name: "Weights & Biases", shape: "" },
  googlecolab: { file: "googlecolab.svg", name: "Google Colab", shape: "ic-land" },
  jupyter: { file: "jupyter.svg", name: "Jupyter", shape: "" },
  docker: { file: "docker.svg", name: "Docker", shape: "ic-land" },
  youtube: { file: "youtube.svg", name: "YouTube", shape: "ic-land" },
  pytorch: { file: "pytorch.svg", name: "PyTorch", shape: "" },
  nvidia: { file: "nvidia.svg", name: "NVIDIA", shape: "ic-wide" },
  amd: { file: "amd.svg", name: "AMD", shape: "ic-wide ic-ink" },
  intel: null,
  stripe: { file: "stripe.svg", name: "Stripe", shape: "ic-wide" },
};

export function iconOf(source: keyof typeof ICONS): IconInfo | null {
  return ICONS[source];
}

export function sourceName(source: keyof typeof ICONS): string {
  return ICONS[source]?.name ?? "Other";
}

/** Every file the profile components load from the kit, so a test can check public/kit holds them. */
export function iconFiles(): string[] {
  return Object.values(ICONS).flatMap((i) => (i ? [`icons/${i.file}`] : []));
}

export function fullName(person: ProfilePerson): string {
  return [person.title, person.firstName, person.lastName].filter((part): part is string => Boolean(part)).join(" ");
}

/** "GeForce RTX 5090" -> "RTX 5090"; "Radeon RX 7900 XTX" -> "RX 7900 XTX". */
export function shortCardName(gpuName: string): string {
  return gpuName.replace(/^(GeForce|Radeon|Intel)\s+/i, "");
}

export function usd(cents: number): string {
  const whole = cents % 100 === 0;
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Keeps a number with its unit on one line: 32 GB never breaks. */
export function nb(text: string): string {
  return text.replace(/(\d) (GB|px|h)\b/g, "$1 $2");
}
