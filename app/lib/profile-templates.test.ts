import { describe, expect, it } from "vitest";
import { getPath } from "./editor-state";
import { applyTemplate, isEmptyDraft, PROFILE_TEMPLATES } from "./profile-templates";

describe("the role templates", () => {
  it("offers student, engineer, data scientist and researcher", () => {
    expect(PROFILE_TEMPLATES.map((t) => t.id)).toEqual(["student", "engineer", "data-scientist", "researcher"]);
  });

  it("switches on the sections the role usually fills, with their blank shapes", () => {
    const draft = applyTemplate({}, "researcher");
    for (const section of ["projects", "compare", "plan", "writing"]) expect(getPath(draft, section)).toBeDefined();
    expect((getPath(draft, "projects.items") as unknown[]).length).toBe(6);
  });

  it("sets the role and the pronoun, and fills in nothing else", () => {
    const draft = applyTemplate({}, "student");
    expect(draft.role).toBe("Computer science student");
    expect(draft.pronoun).toBe("their");
    expect(draft.lead).toBeUndefined();
    expect(JSON.stringify(getPath(draft, "projects.items"))).not.toMatch(/"title":"[^"]/);
  });

  it("never overwrites what the owner already wrote", () => {
    const draft = applyTemplate({ role: "Robotics student", plan: { intro: "Mine", jobs: [] } }, "student");
    expect(draft.role).toBe("Robotics student");
    expect(getPath(draft, "plan.intro")).toBe("Mine");
  });

  it("gives hints for fields the editor shows, worded for the role", () => {
    const paths = new Set(["lead", "projects.intro", "projects.title", "compare.today.label", "compare.today.value", "compare.funded.value", "plan.intro", "writing.title"]);
    for (const t of PROFILE_TEMPLATES) {
      for (const path of Object.keys(t.hints)) expect(paths.has(path)).toBe(true);
      expect(t.hints.lead).toBeTruthy();
    }
    expect(PROFILE_TEMPLATES.find((t) => t.id === "researcher")?.hints["writing.title"]).toContain("papers");
  });
});

describe("isEmptyDraft", () => {
  it("is empty before anything is written", () => {
    expect(isEmptyDraft({})).toBe(true);
    expect(isEmptyDraft({ pronoun: "their" })).toBe(true);
    expect(isEmptyDraft({ role: "Engineer" })).toBe(false);
  });
});
