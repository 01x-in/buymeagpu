import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { DashboardPage, type DashboardProps } from "./dashboard";

const gpus = [
  { id: "rtx-5090", name: "GeForce RTX 5090", vramGb: 32, currentPriceCents: 199_900 },
  { id: "rx-7900-xtx", name: "Radeon RX 7900 XTX", vramGb: 24, currentPriceCents: 99_900 },
];

/** The opening tag of the goal button for a card, whatever order React writes the attributes in. */
function buttonFor(html: string, gpuId: string): string {
  return html.match(new RegExp(`<button[^>]*value="${gpuId}"[^>]*>`))?.[0] ?? "";
}

function render(props: DashboardProps): { html: string; text: string } {
  const Stub = createRoutesStub([{ path: "/dashboard", Component: () => <DashboardPage {...props} /> }]);
  const html = renderToString(<Stub initialEntries={["/dashboard"]} />);
  const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
  return { html, text };
}

describe("dashboard, signed out", () => {
  const { html, text } = render({ signedIn: false });

  it("asks the visitor to log in", () => {
    expect(text).toContain("Log in to see your GPU goal");
    expect(html).toMatch(/<dialog[^>]*class="auth"/);
  });
});

const signedIn = {
  signedIn: true as const,
  handle: "tina",
  goal: { gpuId: "rtx-5090", gpuName: "GeForce RTX 5090", targetCents: 199_900, raisedCents: 124_000 },
  gpus,
  preselect: null,
  payouts: "on" as const,
  payoutsError: null,
};

describe("dashboard, your page", () => {
  it("links to the profile editor", () => {
    const { html, text } = render({ ...signedIn, page: { published: true, unpublished: false } });
    expect(html).toMatch(/<a[^>]*href="\/dashboard\/page"[^>]*>Edit your page<\/a>/);
    expect(text).toContain("Your page is published.");
  });

  it("says when the draft has changes that are not published", () => {
    expect(render({ ...signedIn, page: { published: true, unpublished: true } }).text).toContain("Unpublished changes");
  });

  it("says when the page was never published", () => {
    expect(render({ ...signedIn, page: { published: false, unpublished: false } }).text).toContain("Your page shows only your card until you publish it.");
  });
});

describe("dashboard, signed in", () => {
  it("shows the page address and the current goal with progress", () => {
    const { text } = render({
      signedIn: true,
      handle: "tina",
      goal: { gpuId: "rtx-5090", gpuName: "GeForce RTX 5090", targetCents: 199_900, raisedCents: 124_000 },
      gpus,
      preselect: null,
      payouts: "on",
      payoutsError: null,
    });
    expect(text).toContain("buymeagpu.com/tina");
    expect(text).toContain("GeForce RTX 5090");
    expect(text).toContain("$1,240 of $1,999");
    expect(text).toContain("62% funded");
  });

  it("asks for a card when there is no goal yet", () => {
    const { text } = render({ signedIn: true, handle: "tina", goal: null, gpus, preselect: null, payouts: "on", payoutsError: null });
    expect(text).toContain("Pick the card you need");
  });

  it("offers every card as a goal through a form post, marking the current one", () => {
    const { html } = render({
      signedIn: true,
      handle: "tina",
      goal: { gpuId: "rtx-5090", gpuName: "GeForce RTX 5090", targetCents: 199_900, raisedCents: 0 },
      gpus,
      preselect: null,
      payouts: "on",
      payoutsError: null,
    });
    expect(html).toMatch(/<form[^>]*method="post"/);
    const current = buttonFor(html, "rtx-5090");
    expect(current).toContain('name="gpuId"');
    expect(current).toContain('aria-pressed="true"');
    const other = buttonFor(html, "rx-7900-xtx");
    expect(other).toContain('name="gpuId"');
    expect(other).toContain('type="submit"');
    expect(other).toContain('aria-pressed="false"');
  });

  it("says when the chosen card couldn't be set", () => {
    const { text } = render({ signedIn: true, handle: "tina", goal: null, gpus, preselect: null, payouts: "on", payoutsError: null, goalError: "unknown-gpu" });
    expect(text).toContain("That card isn't in the catalog any more. Pick another.");
  });

  it("marks the card chosen from the catalog link", () => {
    const { html } = render({ signedIn: true, handle: "tina", goal: null, gpus, preselect: "rx-7900-xtx", payouts: "on", payoutsError: null });
    expect(buttonFor(html, "rx-7900-xtx")).toContain('aria-pressed="true"');
  });
});

describe("dashboard payouts", () => {
  const signedIn = { signedIn: true as const, handle: "tina", goal: null, gpus, preselect: null };

  it("offers to connect Stripe with a country, posting to the connect route", () => {
    const { html, text } = render({ ...signedIn, payouts: "none", payoutsError: null });
    expect(text).toContain("Connect Stripe to take payments");
    expect(html).toMatch(/<form[^>]*action="\/dashboard\/stripe\/connect"/);
    expect(html).toContain('<label for="country">Your country</label>');
  });

  it("asks to finish onboarding when Stripe isn't ready yet", () => {
    const { text } = render({ ...signedIn, payouts: "pending", payoutsError: null });
    expect(text).toContain("Finish setting up Stripe");
  });

  it("says payouts are on when Stripe is ready", () => {
    const { text } = render({ ...signedIn, payouts: "on", payoutsError: null });
    expect(text).toContain("Payouts are on");
  });

  it("says when the country isn't supported yet", () => {
    const { text } = render({ ...signedIn, payouts: "none", payoutsError: "unsupported-country" });
    expect(text).toContain("Buy me a GPU isn't available in your country yet");
  });
});

describe("dashboard badge", () => {
  it("shows the README badge code with the creator's own handle and a live preview", () => {
    const { html, text } = render({ signedIn: true, handle: "tina", goal: null, gpus, preselect: null, payouts: "on", payoutsError: null });
    expect(text).toContain("Add the badge to your README");
    expect(text.replace(/&amp;/g, "&")).toContain("[![Buy me a GPU](https://buymeagpu.com/badge/tina.svg)](https://buymeagpu.com/tina)");
    expect(html).toContain('src="/badge/tina.svg"');
  });
});

describe("dashboard price history", () => {
  const goal = { gpuId: "rtx-5090", gpuName: "GeForce RTX 5090", targetCents: 194_900, raisedCents: 0 };

  it("says when the price was checked and the lowest in 30 days", () => {
    const { text } = render({
      signedIn: true, handle: "tina", goal, gpus, preselect: null, payouts: "on", payoutsError: null,
      prices: { checkedAt: Date.UTC(2026, 11, 11), lowest30dCents: 189_900 },
    });
    expect(text).toContain("Price checked Dec 11, 2026");
    expect(text).toContain("Lowest in the last 30 days: $1,899");
  });

  it("leaves out the lowest when there's no history yet", () => {
    const { text } = render({
      signedIn: true, handle: "tina", goal, gpus, preselect: null, payouts: "on", payoutsError: null,
      prices: { checkedAt: Date.UTC(2026, 11, 11), lowest30dCents: null },
    });
    expect(text).toContain("Price checked Dec 11, 2026");
    expect(text).not.toContain("Lowest in the last 30 days");
  });
});

