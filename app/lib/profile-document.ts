import { z } from "zod";

/**
 * The profile document: everything an owner writes in the profile editor (docs/plan-profile-editor.md).
 * It is stored whole as JSON in profile_pages and checked with this schema on every write and read.
 * The page link, the title and the names live on users and profiles, and the card, the money and the
 * supporters come from the payments tables, so none of them can be set through a document.
 */

/** Saved documents over this many bytes are refused before parsing. */
export const PROFILE_DOCUMENT_MAX_BYTES = 64 * 1024;

/** The services an owner can link to, with the only hosts their links may use. */
export const ACCOUNT_SOURCES = {
  github: { name: "GitHub", hosts: ["github.com", "gist.github.com"] },
  "hugging-face": { name: "Hugging Face", hosts: ["huggingface.co"] },
  kaggle: { name: "Kaggle", hosts: ["www.kaggle.com", "kaggle.com"] },
  arxiv: { name: "arXiv", hosts: ["arxiv.org"] },
  googlescholar: { name: "Google Scholar", hosts: ["scholar.google.com"] },
  orcid: { name: "ORCID", hosts: ["orcid.org"] },
  linkedin: { name: "LinkedIn", hosts: ["www.linkedin.com", "linkedin.com"] },
  wandb: { name: "Weights & Biases", hosts: ["wandb.ai"] },
  googlecolab: { name: "Google Colab", hosts: ["colab.research.google.com"] },
  jupyter: { name: "Jupyter", hosts: ["nbviewer.org"] },
  docker: { name: "Docker Hub", hosts: ["hub.docker.com"] },
  youtube: { name: "YouTube", hosts: ["www.youtube.com", "youtube.com", "youtu.be"] },
} as const satisfies Record<string, { name: string; hosts: readonly string[] }>;

export type AccountSource = keyof typeof ACCOUNT_SOURCES;

const SOURCE_IDS = Object.keys(ACCOUNT_SOURCES) as [AccountSource, ...AccountSource[]];

/** Line glyphs the plan diagram may use besides the services' own icons. */
export const UI_GLYPHS = ["calendar", "gauge", "server", "tags", "bot", "zap", "cpu", "microchip", "audio-lines"] as const;

export const PRONOUNS = ["their", "his", "her"] as const;

// ---- plain text

/** Control characters other than tab and line breaks, and the marks that reverse or isolate text direction. */
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‎‏‪-‮⁦-⁩]/;

/** One line of plain text: runs of spaces and line breaks become one space, the ends are trimmed, then the limit applies. */
function text(max: number): z.ZodType<string, string> {
  return z
    .string()
    .refine((s: string) => !HIDDEN_CHARACTERS.test(s), { error: "Remove the hidden characters from this text." })
    .transform((s: string) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(max));
}

// ---- links

/** Why a link cannot be used for this source, or null when it can. */
export function linkProblem(source: AccountSource, raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Use a link that starts with https://.";
  }
  if (url.protocol !== "https:") return "Use a link that starts with https://.";
  if (url.username || url.password || url.port) return "Use a plain link, without a user name, password or port.";
  const { name, hosts } = ACCOUNT_SOURCES[source];
  if (!(hosts as readonly string[]).includes(url.hostname)) return `Use a ${name} link, on ${hosts[0]}.`;
  return null;
}

const url = z.string().trim().max(300);

function isAccountSource(value: unknown): value is AccountSource {
  return typeof value === "string" && Object.hasOwn(ACCOUNT_SOURCES, value);
}

/** an object with a source and an optional url, the url checked against the source's hosts */
type LinkShape<T extends z.ZodRawShape> = { source: z.ZodEnum<{ [K in AccountSource]: K }>; url: z.ZodOptional<typeof url> } & T;

function withLink<T extends z.ZodRawShape>(shape: T): z.ZodObject<LinkShape<T>, z.core.$strict> {
  return z.strictObject({ source: z.enum(SOURCE_IDS), url: url.optional(), ...shape }).superRefine((value, ctx) => {
    // the generic shape hides the two known keys from the compiler, so read them through checks, not casts
    const source: unknown = "source" in value ? value.source : undefined;
    const link: unknown = "url" in value ? value.url : undefined;
    if (typeof link !== "string" || !isAccountSource(source)) return;
    const problem = linkProblem(source, link);
    if (problem) ctx.addIssue({ code: "custom", path: ["url"], message: problem });
  });
}

// ---- sections

const icon = z.enum([...SOURCE_IDS, "pytorch", ...UI_GLYPHS.map((g) => `ui:${g}` as const)]);

const link = withLink({ label: text(24) });

const projects = z.strictObject({
  title: text(52).optional(),
  intro: text(170),
  items: z.array(withLink({ title: text(36), detail: text(44), metric: text(10) })).min(6).max(9),
  featured: withLink({
    path: z.array(text(40)).max(3).optional(),
    title: text(40),
    tags: z.array(text(32)).max(4).optional(),
    stats: z.array(z.strictObject({ value: text(10), label: text(28) })).max(3).optional(),
    text: text(160).optional(),
    table: z.strictObject({
      columns: z.tuple([text(32), text(32)]),
      rows: z.array(z.strictObject({ label: text(32), value: text(16), bar: z.number().min(0).max(100).optional() })).max(6),
    }),
  }),
});

const side = z.strictObject({ label: text(32), value: text(44) });

const compare = z
  .strictObject({
    heading: text(28).optional(),
    todayGb: z.number().int().min(1).max(1024).optional(),
    today: side,
    funded: side,
  })
  .superRefine((value, ctx) => {
    if (value.heading === undefined && value.todayGb === undefined) {
      ctx.addIssue({ code: "custom", path: ["todayGb"], message: "Write the memory you have today, in GB, or a heading of your own." });
    }
  });

const plan = z.strictObject({
  intro: text(110),
  output: z.strictObject({ label: text(10).optional(), icon: icon.optional() }).optional(),
  jobs: z.array(z.strictObject({ title: text(40), detail: text(80), lane: text(11), meta: text(12), icon })).length(3),
});

const value = z.number().min(-1e12).max(1e12);

const chart = z
  .strictObject({
    source: z.enum(SOURCE_IDS),
    repo: text(60),
    title: text(44),
    unit: text(4).optional(),
    min: value.optional(),
    max: value.optional(),
    from: text(12).optional(),
    to: text(12).optional(),
    series: z.array(z.strictObject({ label: text(22), values: z.array(value).min(2).max(12) })).min(1).max(6),
  })
  .superRefine((c, ctx) => {
    if (new Set(c.series.map((s) => s.values.length)).size > 1) {
      ctx.addIssue({ code: "custom", path: ["series"], message: "Give every line the same number of points." });
    }
    if (c.min !== undefined && c.max !== undefined && c.min >= c.max) {
      ctx.addIssue({ code: "custom", path: ["max"], message: "Make the highest value larger than the lowest." });
    }
  });

const writing = z.strictObject({
  title: text(40).optional(),
  items: z.array(withLink({ title: text(38), kind: text(12), detail: text(60) })).max(3),
  chart: chart.optional(),
});

export const profileDocumentSchema = z.strictObject({
  role: text(40),
  lead: text(200),
  pronoun: z.enum(PRONOUNS).default("their"),
  links: z.array(link).max(6).optional(),
  projects: projects.optional(),
  compare: compare.optional(),
  plan: plan.optional(),
  writing: writing.optional(),
});

export type ProfileDocument = z.output<typeof profileDocumentSchema>;

// ---- parsing, with one plain message per field

export type ProfileDocumentResult = { ok: true; data: ProfileDocument } | { ok: false; errors: Record<string, string> };

/** The message for a failed check that has none of its own, in the words the editor shows under the field. */
function message(issue: z.core.$ZodRawIssue): string | undefined {
  switch (issue.code) {
    case "too_big":
      if (issue.origin === "string") return `Keep this under ${Number(issue.maximum)} characters.`;
      if (issue.origin === "array") return issue.exact ? `Add exactly ${Number(issue.maximum)}.` : `Keep this to ${Number(issue.maximum)} at most.`;
      return `Use a number up to ${Number(issue.maximum)}.`;
    case "too_small":
      if (issue.origin === "string") return "Fill in this field.";
      if (issue.origin === "array") return issue.exact ? `Add exactly ${Number(issue.minimum)}.` : `Add at least ${Number(issue.minimum)}.`;
      return `Use a number of at least ${Number(issue.minimum)}.`;
    case "invalid_type":
      if (issue.input === undefined) return "Fill in this field.";
      return issue.expected === "number" || issue.expected === "int" ? "Use a whole number." : "This field holds the wrong kind of value.";
    case "invalid_value":
      return "Pick one of the options.";
    case "unrecognized_keys":
      return `Remove the unknown field${issue.keys.length > 1 ? "s" : ""}: ${issue.keys.join(", ")}.`;
    default:
      return undefined;
  }
}

/** Checks a document; on failure, one message per field path ("projects.items.0.title"; "(document)" for the whole). */
export function parseProfileDocument(input: unknown): ProfileDocumentResult {
  const result = profileDocumentSchema.safeParse(input, { error: message });
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.length ? issue.path.join(".") : "(document)";
    errors[path] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Reads a saved document from its JSON text, refusing an oversized one before parsing it. */
export function profileDocumentFromJson(json: string): ProfileDocumentResult {
  if (new TextEncoder().encode(json).byteLength > PROFILE_DOCUMENT_MAX_BYTES) {
    return { ok: false, errors: { "(document)": "This page is too large to save." } };
  }
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch {
    return { ok: false, errors: { "(document)": "This page could not be read." } };
  }
  return parseProfileDocument(input);
}
