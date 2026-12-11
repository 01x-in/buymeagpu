import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { parseProfileDocument, type ProfileDocument } from "~/lib/profile-document";
import { ProfilePage, type ProfilePageProps } from "./profile-page";

const PROTOTYPES = import.meta.glob("../../../profile_prototype/data/*.json", { eager: true, import: "default" });
function prototypeDocument(name: string): ProfileDocument {
  const raw = { ...(PROTOTYPES[`../../../profile_prototype/data/${name}.json`] as Record<string, unknown>) };
  for (const key of ["handle", "title", "firstName", "lastName", "goal", "supporters"]) delete raw[key];
  const parsed = parseProfileDocument(raw);
  if (!parsed.ok) throw new Error(`prototype ${name} does not parse`);
  return parsed.data;
}

const base: ProfilePageProps = {
  person: { handle: "strange", title: "Dr", firstName: "Stephan", lastName: "Strange" },
  doc: prototypeDocument("strange"),
  goal: { gpuName: "GeForce RTX 4090", maker: "nvidia", vramGb: 24, targetCents: 159_900, raisedCents: 101_600, supporters: 37 },
  latest: [
    { name: "Christine Palmer", note: "For the ICU forecasts", amountCents: 10_000 },
    { name: null, note: null, amountCents: 500 },
  ],
  acceptingPayments: true,
  chipInError: null,
};

function render(props: ProfilePageProps): { html: string; text: string } {
  const Stub = createRoutesStub([{ path: "/:handle", Component: () => <ProfilePage {...props} /> }]);
  const html = renderToString(<Stub initialEntries={[`/${props.person.handle}`]} />);
  const text = html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ");
  return { html, text };
}

const sectionIds = (html: string): string[] => [...html.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map((m) => m[1] ?? "");

describe("a full profile", () => {
  const { html, text } = render(base);

  it("names the owner, with the title, and the card in the hero", () => {
    expect(text).toContain("Dr Stephan Strange's RTX 4090 GPU fund");
    expect(text).toContain("Every dollar goes straight to his Stripe account.");
    expect(text).toContain("Data scientist. $1,016 of $1,599 raised from 37 supporters.");
  });

  it("uses the first name alone in headings", () => {
    expect(text).toContain("Stephan's projects on Kaggle and GitHub");
    expect(text).toContain("Stephan's plan for the RTX 4090");
    expect(text).toContain("Chip in for Stephan's card");
  });

  it("has every section in the page's order", () => {
    expect(sectionIds(html)).toEqual(["work", "statement", "plan", "chip-in", "papers"]);
  });

  it("links the nav to the sections it has", () => {
    for (const id of ["work", "plan", "papers"]) expect(html).toContain(`href="#${id}"`);
  });

  it("builds the statement heading from today's memory and the card's", () => {
    expect(text).toContain("From 8 GB to 24 GB");
  });

  it("draws the plan as a lanes diagram with the three jobs", () => {
    const spec = html.match(/<script type="application\/json">([\s\S]*?)<\/script>/)?.[1] ?? "";
    expect(JSON.parse(spec)).toMatchObject({ layout: "lanes", input: { meta: "24 GB" }, lanes: [{ label: "Forecast" }, { label: "Weekly run" }, { label: "Scores" }] });
  });

  it("shows the latest chip-ins, with no note for a supporter who left none", () => {
    expect(text).toContain("Christine Palmer");
    expect(text).toContain("Anonymous");
    expect(text).toContain("No note");
  });

  it("states what the money left needs", () => {
    expect(text).toContain("The RTX 4090 is $583 away");
  });
});

describe("optional sections", () => {
  const without = (key: keyof ProfileDocument): string[] => {
    const doc: ProfileDocument = { ...base.doc } as ProfileDocument;
    delete doc[key];
    return sectionIds(render({ ...base, doc }).html);
  };

  it("leaves out each section whose data is missing", () => {
    expect(without("projects")).not.toContain("work");
    expect(without("compare")).not.toContain("statement");
    expect(without("plan")).not.toContain("plan");
    expect(without("writing")).not.toContain("papers");
  });

  it("drops the nav word with its section", () => {
    const doc: ProfileDocument = { role: "Engineer", lead: "Builds things.", pronoun: "their" };
    const { html } = render({ ...base, doc });
    expect(html).not.toContain('href="#work"');
    expect(html).not.toContain('href="#papers"');
  });
});

describe("a profile with no published page yet", () => {
  const { html, text } = render({ ...base, doc: null });

  it("still shows the hero, the chip-in box and the close", () => {
    expect(sectionIds(html)).toEqual(["chip-in"]);
    expect(text).toContain("Dr Stephan Strange's RTX 4090 GPU fund");
    expect(text).toContain("Stephan is raising money for a GeForce RTX 4090.");
    expect(text).toContain("The RTX 4090 is $583 away");
  });

  it("says their when there is no pronoun to go by", () => {
    expect(text).toContain("straight to their Stripe account");
  });
});

describe("the chip-in box", () => {
  it("posts the amount, the name and the note, with labels you can see", () => {
    const { html, text } = render(base);
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toMatch(/<input[^>]*name="amount"/);
    expect(html).toContain('<label for="g-name">');
    expect(html).toContain('<label for="g-note">');
    expect(text).toContain("$25 covers 1.6% of the card");
    expect(text).toContain("Chip in $25");
  });

  it("says plainly when the page can't take money yet", () => {
    const { html, text } = render({ ...base, acceptingPayments: false });
    expect(text).toContain("Stephan hasn't finished setting up payouts yet");
    expect(html).not.toMatch(/<input[^>]*name="amount"/);
  });

  it("shows the error from a failed chip-in", () => {
    expect(render({ ...base, chipInError: "Choose an amount from $1 to $10,000." }).text).toContain("Choose an amount from $1 to $10,000.");
  });
});

describe("safety", () => {
  it("escapes everything the owner wrote", () => {
    const doc = { ...base.doc, lead: '<img src=x onerror="alert(1)">' } as ProfileDocument;
    const { html } = render({ ...base, doc });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });

  it("keeps the diagram's JSON from closing its script tag", () => {
    const doc: ProfileDocument = { ...base.doc } as ProfileDocument;
    if (!doc.plan) throw new Error("fixture has a plan");
    doc.plan = { ...doc.plan, jobs: [{ ...doc.plan.jobs[0], lane: "</script>" }, doc.plan.jobs[1], doc.plan.jobs[2]] as typeof doc.plan.jobs };
    const { html } = render({ ...base, doc });
    expect(html).not.toContain('"</script>');
    expect(html).toContain("\\u003c/script>");
  });

  it("links an account only to the address the schema allowed, and never passes the page's standing to it", () => {
    const doc = { ...base.doc, links: [{ source: "github", label: "stephanstrange", url: "https://github.com/stephanstrange" }] } as ProfileDocument;
    const { html } = render({ ...base, doc });
    expect(html).toMatch(/<a[^>]*href="https:\/\/github.com\/stephanstrange"[^>]*rel="me nofollow noopener"/);
  });
});
