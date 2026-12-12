import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { GoalPageView, type GoalPageProps } from "./goal";

const base: GoalPageProps = {
  handle: "tina",
  gpuName: "GeForce RTX 5090",
  targetCents: 199_900,
  raisedCents: 124_000,
  acceptingPayments: true,
  error: null,
};

function render(props: GoalPageProps): { html: string; text: string } {
  const Stub = createRoutesStub([{ path: "/:handle", Component: () => <GoalPageView {...props} /> }]);
  const html = renderToString(<Stub initialEntries={["/tina"]} />);
  const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
  return { html, text };
}

describe("public goal page", () => {
  it("shows whose page it is, the card and the progress", () => {
    const { text } = render(base);
    expect(text).toContain("buymeagpu.com/tina");
    expect(text).toContain("GeForce RTX 5090");
    expect(text).toContain("$1,240 of $1,999");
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
    expect(text).toContain("tina hasn't finished setting up payouts yet");
    expect(html).not.toMatch(/<input[^>]*name="amount"/);
  });

  it("shows the error from a failed chip-in", () => {
    const { text } = render({ ...base, error: "Choose an amount from $1 to $10,000." });
    expect(text).toContain("Choose an amount from $1 to $10,000.");
  });

  it("says the goal is reached when it is", () => {
    const { text } = render({ ...base, raisedCents: 199_900 });
    expect(text).toContain("100% funded");
  });
});
