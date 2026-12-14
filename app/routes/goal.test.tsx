import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { ProfilePage } from "~/components/profile/profile-page";
import { kitLinks } from "~/components/profile/kit";
import { type GoalPageData, goalMeta, handle } from "./goal";

// The public page of an owner who has not published a profile yet: what every existing goal page shows
// after this change. The full profile is covered in components/profile/profile-page.test.tsx.
const base: GoalPageData = {
  person: { handle: "tina", title: null, firstName: "Tina", lastName: "Tensor" },
  doc: null,
  goal: { gpuName: "GeForce RTX 5090", maker: "nvidia", vramGb: 32, targetCents: 199_900, raisedCents: 124_000, supporters: 41 },
  latest: [],
  acceptingPayments: true,
};

function render(data: GoalPageData, error: string | null = null): { html: string; text: string } {
  const Stub = createRoutesStub([{ path: "/:handle", Component: () => <ProfilePage {...data} chipInError={error} /> }]);
  const html = renderToString(<Stub initialEntries={["/tina"]} />);
  const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
  return { html, text };
}

describe("public goal page", () => {
  it("shows whose page it is, the card and the progress", () => {
    const { text } = render(base);
    expect(text).toContain("buymeagpu.com/tina");
    expect(text).toContain("Tina Tensor's RTX 5090 GPU fund");
    expect(text).toContain("$1,240 of $1,999 raised from 41 supporters");
    expect(text).toContain("62% funded");
  });

  it("has a chip-in form that posts amount, name and note, with labels", () => {
    const { html, text } = render(base);
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toMatch(/<input[^>]*name="amount"/);
    expect(html).toContain('<label for="g-name">');
    expect(html).toContain('<label for="g-note">');
    expect(text).toContain("$25 covers 1.3% of the card");
    expect(text).toContain("Chip in $25");
  });

  it("says plainly when the page can't take money yet", () => {
    const { html, text } = render({ ...base, acceptingPayments: false });
    expect(text).toContain("Tina hasn't finished setting up payouts yet");
    expect(html).not.toMatch(/<input[^>]*name="amount"/);
  });

  it("shows the error from a failed chip-in", () => {
    expect(render(base, "Choose an amount from $1 to $10,000.").text).toContain("Choose an amount from $1 to $10,000.");
  });

  it("says the goal is reached when it is", () => {
    const { text } = render({ ...base, goal: { ...base.goal, raisedCents: 199_900 } });
    expect(text).toContain("100% funded");
    expect(text).toContain("The RTX 5090 is funded");
  });
});

describe("head and look", () => {
  const tags = goalMeta({ ...base, doc: { role: "Engineer", lead: "Builds things.", pronoun: "her" } });

  it("titles the page with the full name and the card", () => {
    expect(tags).toContainEqual({ title: "Tina Tensor: GPU fund for a RTX 5090 · Buy me a GPU" });
    expect(tags).toContainEqual({ name: "description", content: "Tina Tensor, engineer, is raising $1,999 for a GeForce RTX 5090. Anyone can chip in." });
    expect(tags).toContainEqual({ tagName: "link", rel: "canonical", href: "https://buymeagpu.com/tina" });
  });

  it("renders with the design kit and links its stylesheets", () => {
    expect(handle).toEqual({ styles: "kit" });
    expect(kitLinks().map((l) => l.href)).toContain("/kit/system.css");
  });
});
