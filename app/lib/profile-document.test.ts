import { describe, expect, it } from "vitest";
import {
  PROFILE_DOCUMENT_MAX_BYTES,
  parseProfileDocument,
  profileDocumentFromJson,
  profileDocumentSchema,
  text,
} from "./profile-document";

// The four prototype profiles, as the editor prototype writes them. The page link, the names and the
// title live on users and profiles, and the goal and supporters come from the payments tables, so
// those keys are taken off before parsing (plan-profile-editor.md, section 3).
const PROTOTYPES = import.meta.glob("../../profile_prototype/data/*.json", { eager: true, import: "default" });
const STORED_ELSEWHERE = ["handle", "title", "firstName", "lastName", "goal", "supporters"];
function documentOf(profile: unknown): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...(profile as Record<string, unknown>) };
  for (const key of STORED_ELSEWHERE) delete copy[key];
  return copy;
}
const strange = (): Record<string, unknown> => documentOf(structuredClone(PROTOTYPES["../../profile_prototype/data/strange.json"]));

const minimal = { role: "Engineer", lead: "I maintain an inference server for AMD cards." };
const projectItem = { source: "github", title: "owner/repo", detail: "Python · a tool", metric: "12 ★" };
const projects = (count: number): Record<string, unknown> => ({
  intro: "Code and models.",
  items: Array.from({ length: count }, () => ({ ...projectItem })),
  featured: { source: "github", title: "repo", table: { columns: ["Model", "Score"], rows: [] } },
});
const job = { title: "Train it", detail: "On the full set.", lane: "Train", meta: "31 h", icon: "pytorch" };
const chart = (series: unknown[], extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  items: [],
  chart: { source: "wandb", repo: "me / run", title: "Score by run", series, ...extra },
});

/** the field errors of a document that must fail */
function errorsOf(input: unknown): Record<string, string> {
  const result = parseProfileDocument(input);
  if (result.ok) throw new Error("expected the document to be refused");
  return result.errors;
}

describe("the prototype profiles", () => {
  it("finds all four", () => {
    expect(Object.keys(PROTOTYPES)).toHaveLength(4);
  });

  for (const [file, profile] of Object.entries(PROTOTYPES)) {
    it(`parses ${file.split("/").pop()}`, () => {
      const result = parseProfileDocument(documentOf(profile));
      expect(result.ok ? "ok" : result.errors).toBe("ok");
    });
  }
});

describe("the smallest document", () => {
  it("needs only a role and a lead line, and defaults the pronoun to their", () => {
    const result = parseProfileDocument(minimal);
    expect(result).toEqual({ ok: true, data: { ...minimal, pronoun: "their" } });
  });

  it("refuses a document without a lead line", () => {
    expect(errorsOf({ role: "Engineer" })).toHaveProperty("lead");
  });

  it("accepts their, his and her, and nothing else", () => {
    expect(parseProfileDocument({ ...minimal, pronoun: "her" }).ok).toBe(true);
    expect(errorsOf({ ...minimal, pronoun: "its" })).toHaveProperty("pronoun");
  });
});

describe("strict keys", () => {
  it("refuses an unknown key at the top", () => {
    expect(errorsOf({ ...minimal, theme: "dark" })).toHaveProperty("(document)");
  });

  it("refuses an unknown key inside a list item", () => {
    expect(errorsOf({ ...minimal, links: [{ source: "github", label: "me", onclick: "x" }] })).toHaveProperty("links.0");
  });

  it("refuses the fields stored elsewhere, so the editor can never set the goal or the handle", () => {
    for (const key of ["handle", "firstName", "goal", "supporters"]) {
      expect(parseProfileDocument({ ...minimal, [key]: "x" }).ok).toBe(false);
    }
  });
});

describe("plain text", () => {
  it("collapses runs of spaces and line breaks into one space and trims the ends", () => {
    const result = parseProfileDocument({ ...minimal, lead: "  Trains   models\non a\t laptop.  " });
    expect(result.ok && result.data.lead).toBe("Trains models on a laptop.");
  });

  it("counts the limit after collapsing", () => {
    expect(parseProfileDocument({ ...minimal, lead: `${"a".repeat(200)}   ` }).ok).toBe(true);
    expect(errorsOf({ ...minimal, lead: "a".repeat(201) }).lead).toBe("Keep this under 200 characters.");
  });

  it("refuses a field that is only spaces", () => {
    expect(errorsOf({ ...minimal, role: "   " }).role).toBe("Fill in this field.");
  });

  it("refuses control characters", () => {
    expect(errorsOf({ ...minimal, role: "Engineer\u0007" })).toHaveProperty("role");
  });

  it("refuses the characters that reverse text direction, used to disguise names and links", () => {
    expect(errorsOf({ ...minimal, role: "Engineer ‮gnp.exe" })).toHaveProperty("role");
    expect(errorsOf({ ...minimal, role: "Engineer ⁦x⁩" })).toHaveProperty("role");
  });

  it("keeps letters from any language", () => {
    expect(parseProfileDocument({ ...minimal, role: "Pesquisador, São Vicente" }).ok).toBe(true);
  });
});

describe("links", () => {
  const link = (source: string, url?: string): Record<string, unknown> => ({ ...minimal, links: [{ source, label: "me", ...(url ? { url } : {}) }] });

  it("accepts a link without a URL", () => {
    expect(parseProfileDocument(link("github")).ok).toBe(true);
  });

  it("accepts the service's own host over https", () => {
    expect(parseProfileDocument(link("github", "https://github.com/someone")).ok).toBe(true);
    expect(parseProfileDocument(link("hugging-face", "https://huggingface.co/someone")).ok).toBe(true);
    expect(parseProfileDocument(link("linkedin", "https://www.linkedin.com/in/someone")).ok).toBe(true);
    expect(parseProfileDocument(link("googlescholar", "https://scholar.google.com/citations?user=abc")).ok).toBe(true);
  });

  it("accepts the host in any letter case", () => {
    expect(parseProfileDocument(link("github", "https://GitHub.com/someone")).ok).toBe(true);
  });

  it("refuses http", () => {
    expect(errorsOf(link("github", "http://github.com/someone"))["links.0.url"]).toBe("Use a link that starts with https://.");
  });

  it("refuses another service's host", () => {
    expect(errorsOf(link("github", "https://gitlab.com/someone"))["links.0.url"]).toBe("Use a GitHub link, on github.com.");
  });

  it("refuses look-alike hosts", () => {
    for (const url of ["https://github.com.evil.example/x", "https://evilgithub.com/x", "https://gist.github.com.example/x", "https://xn--github-xyz.com/x"]) {
      expect(parseProfileDocument(link("github", url)).ok).toBe(false);
    }
  });

  it("refuses a link with a user name, a password or a port", () => {
    expect(parseProfileDocument(link("github", "https://someone@github.com/x")).ok).toBe(false);
    expect(parseProfileDocument(link("github", "https://a:b@github.com/x")).ok).toBe(false);
    expect(parseProfileDocument(link("github", "https://github.com:8443/x")).ok).toBe(false);
  });

  it("refuses scripts and other schemes", () => {
    expect(parseProfileDocument(link("github", "javascript:alert(1)")).ok).toBe(false);
    expect(parseProfileDocument(link("github", "data:text/html,hi")).ok).toBe(false);
    expect(parseProfileDocument(link("github", "not a link")).ok).toBe(false);
  });

  it("refuses a source that is not an account (PyTorch is an icon only)", () => {
    expect(errorsOf(link("pytorch"))).toHaveProperty("links.0.source");
  });

  it("allows six links and no more", () => {
    const six = Array.from({ length: 6 }, () => ({ source: "github", label: "me" }));
    expect(parseProfileDocument({ ...minimal, links: six }).ok).toBe(true);
    expect(errorsOf({ ...minimal, links: [...six, { source: "github", label: "me" }] }).links).toBe("Keep this to 6 at most.");
  });

  it("checks the host rule on project items too", () => {
    const doc = { ...minimal, projects: projects(6) };
    (doc.projects.items as Array<Record<string, unknown>>)[2].url = "https://huggingface.co/x";
    expect(errorsOf(doc)).toHaveProperty("projects.items.2.url");
  });
});

describe("projects", () => {
  it("takes 6 to 9 items", () => {
    expect(errorsOf({ ...minimal, projects: projects(5) })["projects.items"]).toBe("Add at least 6.");
    expect(parseProfileDocument({ ...minimal, projects: projects(6) }).ok).toBe(true);
    expect(parseProfileDocument({ ...minimal, projects: projects(9) }).ok).toBe(true);
    expect(errorsOf({ ...minimal, projects: projects(10) })["projects.items"]).toBe("Keep this to 9 at most.");
  });

  it("keeps the count column short", () => {
    const doc = { ...minimal, projects: projects(6) };
    (doc.projects.items as Array<Record<string, unknown>>)[0].metric = "12,345,678 ★";
    expect(errorsOf(doc)).toHaveProperty("projects.items.0.metric");
  });

  it("takes bars from 0 to 100 and leaves them optional", () => {
    const doc = (bar?: number): Record<string, unknown> => ({
      ...minimal,
      projects: { ...projects(6), featured: { source: "github", title: "repo", table: { columns: ["A", "B"], rows: [{ label: "x", value: "1", ...(bar === undefined ? {} : { bar }) }] } } },
    });
    expect(parseProfileDocument(doc()).ok).toBe(true);
    expect(parseProfileDocument(doc(0)).ok).toBe(true);
    expect(parseProfileDocument(doc(100)).ok).toBe(true);
    expect(errorsOf(doc(101))).toHaveProperty("projects.featured.table.rows.0.bar");
    expect(errorsOf(doc(-1))).toHaveProperty("projects.featured.table.rows.0.bar");
  });

  it("needs exactly two table columns", () => {
    const doc = { ...minimal, projects: { ...projects(6), featured: { source: "github", title: "repo", table: { columns: ["A"], rows: [] } } } };
    expect(errorsOf(doc)).toHaveProperty("projects.featured.table.columns");
  });

  it("takes six table rows at most", () => {
    const rows = Array.from({ length: 7 }, () => ({ label: "x", value: "1" }));
    const doc = { ...minimal, projects: { ...projects(6), featured: { source: "github", title: "repo", table: { columns: ["A", "B"], rows } } } };
    expect(errorsOf(doc)).toHaveProperty("projects.featured.table.rows");
  });
});

describe("the statement", () => {
  const today = { label: "Laptop, today", value: "8 GB" };
  const funded = { label: "The card", value: "24 GB" };

  it("needs today's memory when there is no heading of its own, since the heading is made from it", () => {
    expect(errorsOf({ ...minimal, compare: { today, funded } })["compare.todayGb"]).toBe("Write the memory you have today, in GB, or a heading of your own.");
    expect(parseProfileDocument({ ...minimal, compare: { todayGb: 8, today, funded } }).ok).toBe(true);
    expect(parseProfileDocument({ ...minimal, compare: { heading: "From slots to 24/7", today, funded } }).ok).toBe(true);
  });

  it("takes a whole number of GB", () => {
    expect(errorsOf({ ...minimal, compare: { todayGb: 7.5, today, funded } })).toHaveProperty("compare.todayGb");
  });
});

describe("the plan", () => {
  it("takes exactly three jobs", () => {
    expect(errorsOf({ ...minimal, plan: { intro: "x", jobs: [job, job] } })["plan.jobs"]).toBe("Add exactly 3.");
    expect(parseProfileDocument({ ...minimal, plan: { intro: "x", jobs: [job, job, job] } }).ok).toBe(true);
  });

  it("takes known icons only", () => {
    const plan = (icon: string): Record<string, unknown> => ({ ...minimal, plan: { intro: "x", jobs: [job, job, { ...job, icon }] } });
    expect(parseProfileDocument(plan("ui:gauge")).ok).toBe(true);
    expect(parseProfileDocument(plan("wandb")).ok).toBe(true);
    expect(errorsOf(plan("ui:skull"))).toHaveProperty("plan.jobs.2.icon");
    expect(errorsOf(plan("../../etc/passwd"))).toHaveProperty("plan.jobs.2.icon");
  });
});

describe("the chart", () => {
  it("needs two to twelve points a line", () => {
    expect(errorsOf({ ...minimal, writing: chart([{ label: "a", values: [1] }]) })).toHaveProperty("writing.chart.series.0.values");
    expect(parseProfileDocument({ ...minimal, writing: chart([{ label: "a", values: [1, 2] }]) }).ok).toBe(true);
  });

  it("needs every line to have the same number of points", () => {
    expect(errorsOf({ ...minimal, writing: chart([{ label: "a", values: [1, 2, 3] }, { label: "b", values: [1, 2] }]) })["writing.chart.series"]).toBe("Give every line the same number of points.");
  });

  it("refuses numbers that are not finite", () => {
    expect(parseProfileDocument({ ...minimal, writing: chart([{ label: "a", values: [1, Number.POSITIVE_INFINITY] }]) }).ok).toBe(false);
    expect(parseProfileDocument({ ...minimal, writing: chart([{ label: "a", values: [1, Number.NaN] }]) }).ok).toBe(false);
  });

  it("needs the lowest value under the highest", () => {
    expect(errorsOf({ ...minimal, writing: chart([{ label: "a", values: [1, 2] }], { min: 5, max: 5 }) })["writing.chart.max"]).toBe("Make the highest value larger than the lowest.");
  });
});

describe("profileDocumentFromJson", () => {
  it("reads a saved document", () => {
    expect(profileDocumentFromJson(JSON.stringify(strange())).ok).toBe(true);
  });

  it("refuses a document over the size limit before parsing it", () => {
    const big = JSON.stringify({ ...minimal, lead: "a".repeat(PROFILE_DOCUMENT_MAX_BYTES) });
    expect(profileDocumentFromJson(big)).toEqual({ ok: false, errors: { "(document)": "This page is too large to save." } });
  });

  it("refuses text that is not JSON", () => {
    expect(profileDocumentFromJson("{nope")).toEqual({ ok: false, errors: { "(document)": "This page could not be read." } });
  });
});

describe("the schema itself", () => {
  it("is the one the parser uses", () => {
    expect(profileDocumentSchema.safeParse(minimal).success).toBe(true);
  });
});

describe("text", () => {
  it("refuses the hidden direction marks, the Arabic letter mark U+061C among them", () => {
    for (const mark of ["\u061C", "\u200E", "\u202E", "\u2066"]) {
      expect(text(40).safeParse(`Ali${mark}ce`).success).toBe(false);
    }
    expect(text(40).safeParse("Alice").success).toBe(true);
  });
});
