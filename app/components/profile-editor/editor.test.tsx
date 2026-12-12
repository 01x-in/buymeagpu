import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseProfileDocument } from "~/lib/profile-document";
import { type EditorProps, ProfileEditor } from "./editor";

const PROTOTYPES = import.meta.glob("../../../profile_prototype/data/strange.json", { eager: true, import: "default" });
const raw = { ...(Object.values(PROTOTYPES)[0] as Record<string, unknown>) };
for (const key of ["handle", "title", "firstName", "lastName", "goal", "supporters"]) delete raw[key];
const parsed = parseProfileDocument(raw);
if (!parsed.ok) throw new Error("fixture does not parse");
const doc = parsed.data;

const base: EditorProps = {
  identity: { handle: "strange", title: "Dr", firstName: "Stephan", lastName: "Strange" },
  page: { draft: doc, published: doc, version: 4, unpublished: false },
  supporters: [
    { id: "c1", name: "Christine Palmer", note: "For the ICU forecasts", noteHidden: false, amountCents: 10_000 },
    { id: "c2", name: null, note: null, noteHidden: false, amountCents: 500 },
  ],
  api: "/dashboard/page/api",
};

function render(props: EditorProps): { html: string; text: string } {
  const html = renderToString(<ProfileEditor {...props} />);
  const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  return { html, text };
}

describe("the editor", () => {
  it("has one card per section of the page, in the page's order", () => {
    const { html } = render(base);
    const ids = [...html.matchAll(/<section[^>]*id="sec-([a-z]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["basics", "links", "projects", "compare", "plan", "writing", "supporters"]);
  });

  it("asks for a title, first name, last name and the page link, each with a label", () => {
    const { html, text } = render(base);
    for (const label of ["Title", "First name", "Last name", "Role", "Page link"]) expect(text).toContain(label);
    expect(html).toContain('value="Stephan"');
    expect(html).toContain("buymeagpu.com/");
    // every text field has an id its label points to; switches are labelled by the label around them
    expect(html).not.toMatch(/<input(?![^>]*(id=|type="checkbox"))[^>]*>/);
  });

  it("counts characters against the schema's limits", () => {
    expect(render(base).text).toContain("7/20");
  });

  it("switches on the optional sections the draft has, and off the others", () => {
    const { html } = render({ ...base, page: { ...base.page, draft: { role: "Engineer", lead: "Builds.", pronoun: "their", projects: doc.projects } } });
    expect(html).toMatch(/id="sec-projects"(?![^>]*is-off)/);
    expect(html).toMatch(/class="sec is-off" id="sec-plan"/);
  });

  it("offers to hide a note only on chip-ins that have one", () => {
    const { text } = render(base);
    expect(text.match(/Hide note/g)?.length).toBe(1);
    expect(text).toContain("Anonymous");
  });

  it("keeps Publish off until there are changes, and offers Discard only after a publish", () => {
    expect(render(base).html).toMatch(/<button[^>]*disabled=""[^>]*>Publish changes/);
    const changed = render({ ...base, page: { ...base.page, unpublished: true } }).html;
    expect(changed).not.toMatch(/<button[^>]*disabled=""[^>]*>Publish changes/);
    expect(changed).toContain("Discard changes");
    expect(render({ ...base, page: { draft: doc, published: null, version: 1, unpublished: true } }).html).not.toContain("Discard changes");
  });

  it("offers the four role templates on a page with nothing written yet, and only then", () => {
    const empty = render({ ...base, page: { draft: null, published: null, version: 0, unpublished: false } }).text;
    expect(empty).toContain("Start from a template");
    for (const label of ["Student", "Engineer", "Data scientist", "Researcher"]) expect(empty).toContain(label);
    expect(render(base).text).not.toContain("Start from a template");
  });

  it("says when nothing was saved yet", () => {
    expect(render({ ...base, page: { draft: null, published: null, version: 0, unpublished: false } }).text).toContain("Not saved yet");
  });
});
