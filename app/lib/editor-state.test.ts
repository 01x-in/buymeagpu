import { describe, expect, it } from "vitest";
import { addItem, BLANK_SECTIONS, getPath, moveItem, removeItem, setPath, toggleSection } from "./editor-state";

const draft = { role: "Engineer", lead: "Builds things.", links: [{ source: "github", label: "a" }, { source: "kaggle", label: "b" }] };

describe("getPath and setPath", () => {
  it("reads a nested value by its dotted path", () => {
    expect(getPath(draft, "links.1.label")).toBe("b");
    expect(getPath(draft, "projects.items.0.title")).toBeUndefined();
  });

  it("writes without changing the original", () => {
    const next = setPath(draft, "links.0.label", "z");
    expect(getPath(next, "links.0.label")).toBe("z");
    expect(getPath(draft, "links.0.label")).toBe("a");
  });

  it("creates the objects and lists a path needs", () => {
    const next = setPath({}, "projects.featured.table.columns.1", "Score");
    expect(next).toEqual({ projects: { featured: { table: { columns: [undefined, "Score"] } } } });
  });

  it("removes an optional field set to empty, so the schema sees it as left out", () => {
    const next = setPath({ ...draft, projects: { title: "x", intro: "y" } }, "projects.title", "");
    expect(next).toEqual({ ...draft, projects: { intro: "y" } });
  });
});

describe("lists", () => {
  it("adds a copy of the blank item at the end", () => {
    const blank = { source: "github", label: "" };
    const next = addItem(draft, "links", blank);
    expect(getPath(next, "links.2")).toEqual(blank);
    expect(getPath(next, "links.2")).not.toBe(blank);
  });

  it("starts a list that does not exist yet", () => {
    expect(getPath(addItem({}, "writing.items", { title: "" }), "writing.items")).toEqual([{ title: "" }]);
  });

  it("moves an item up and down, and not past either end", () => {
    expect(getPath(moveItem(draft, "links", 1, -1), "links.0.label")).toBe("b");
    expect(getPath(moveItem(draft, "links", 0, -1), "links.0.label")).toBe("a");
    expect(getPath(moveItem(draft, "links", 1, 1), "links.1.label")).toBe("b");
  });

  it("removes an item", () => {
    expect(getPath(removeItem(draft, "links", 0), "links")).toEqual([{ source: "kaggle", label: "b" }]);
  });

  it("keeps an empty list when the last item is removed, so a required list that may be empty still validates", () => {
    const one = { writing: { items: [{ title: "a" }] }, projects: { featured: { table: { rows: [{ label: "x" }] } } } };
    expect(getPath(removeItem(one, "writing.items", 0), "writing.items")).toEqual([]);
    expect(getPath(removeItem(one, "projects.featured.table.rows", 0), "projects.featured.table.rows")).toEqual([]);
  });
});

describe("toggleSection", () => {
  it("switches a section on with its blank shape", () => {
    const { draft: next } = toggleSection(draft, {}, "plan", true);
    expect(getPath(next, "plan")).toEqual(BLANK_SECTIONS.plan);
  });

  it("keeps what a section held when it is switched off, and brings it back", () => {
    const withPlan = { ...draft, plan: { intro: "Mine", jobs: [] } };
    const off = toggleSection(withPlan, {}, "plan", false);
    expect(getPath(off.draft, "plan")).toBeUndefined();
    const on = toggleSection(off.draft, off.stash, "plan", true);
    expect(getPath(on.draft, "plan")).toEqual({ intro: "Mine", jobs: [] });
  });

  it("gives every optional section a blank shape with the counts the schema needs", () => {
    expect((BLANK_SECTIONS.projects.items as unknown[]).length).toBe(6);
    expect((BLANK_SECTIONS.plan.jobs as unknown[]).length).toBe(3);
    expect(Object.keys(BLANK_SECTIONS).sort()).toEqual(["compare", "plan", "projects", "writing"]);
  });
});
