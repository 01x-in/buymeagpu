import { BLANK_SECTIONS, type Draft, type OptionalSection } from "./editor-state";

export type TemplateId = "student" | "engineer" | "data-scientist" | "researcher";

export type ProfileTemplate = {
  id: TemplateId;
  label: string;
  /** What the template writes into the role field when it is empty. */
  role: string;
  sections: OptionalSection[];
  /** Placeholder hints for empty fields, by path: how to word it, never example content. */
  hints: Record<string, string>;
};

/**
 * The starting points for a new page (plan-profile-editor.md, section 6): each switches on the sections that
 * role usually fills and words the empty fields' hints for it. They never fill in content.
 */
export const PROFILE_TEMPLATES: readonly ProfileTemplate[] = [
  {
    id: "student",
    label: "Student",
    role: "Computer science student",
    sections: ["projects", "compare", "plan", "writing"],
    hints: {
      lead: "What you study and build, and the GPU you use today.",
      "projects.intro": "Course projects, club work and hackathons, from your linked accounts.",
      "compare.today.label": "Your laptop's GPU, today",
      "compare.funded.value": "What the bigger card lets you train",
      "plan.intro": "Three things you would train or run on the card.",
      "writing.title": "Your coursework and accounts",
    },
  },
  {
    id: "engineer",
    label: "Engineer",
    role: "Engineer",
    sections: ["projects", "compare", "plan", "writing"],
    hints: {
      lead: "What you build or maintain, and what you test it on today.",
      "projects.title": "Your open-source projects on GitHub",
      "projects.intro": "Repositories, packages and images, with the one people use most open.",
      "compare.today.label": "The card you test on today",
      "plan.intro": "Three jobs the card takes on: benchmarks, CI, builds.",
      "writing.title": "Your talks and accounts",
    },
  },
  {
    id: "data-scientist",
    label: "Data scientist",
    role: "Data scientist",
    sections: ["projects", "compare", "plan", "writing"],
    hints: {
      lead: "What you model, from which data, and on what hardware today.",
      "projects.intro": "Competitions, notebooks, code and datasets in one list.",
      "compare.today.value": "What fits in its memory today",
      "plan.intro": "Three models or runs that do not fit on what you have.",
      "writing.title": "Your papers and notebooks",
    },
  },
  {
    id: "researcher",
    label: "Researcher",
    role: "Researcher",
    sections: ["projects", "compare", "plan", "writing"],
    hints: {
      lead: "Your research question, and where you run experiments today.",
      "projects.intro": "Papers, models, code and data, with your main model's card open.",
      "compare.today.label": "Where you train today",
      "plan.intro": "Three experiments the card lets you run every day.",
      "writing.title": "Your papers and accounts",
    },
  },
];

export function templateById(id: string): ProfileTemplate | undefined {
  return PROFILE_TEMPLATES.find((t) => t.id === id);
}

/** True before the owner has written anything (a pronoun alone does not count). */
export function isEmptyDraft(draft: Draft): boolean {
  return Object.keys(draft).every((k) => k === "pronoun");
}

/** Starts a page from a role: switches its sections on and sets the role, leaving whatever is already there. */
export function applyTemplate(draft: Draft, id: TemplateId): Draft {
  const t = templateById(id);
  if (!t) return draft;
  const next: Draft = { ...draft };
  if (next.role === undefined || next.role === "") next.role = t.role;
  if (next.pronoun === undefined) next.pronoun = "their";
  for (const section of t.sections) if (next[section] === undefined) next[section] = structuredClone(BLANK_SECTIONS[section]);
  return next;
}
