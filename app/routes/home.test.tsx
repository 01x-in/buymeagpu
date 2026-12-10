import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Landing, meta } from "./home";

const html = renderToString(<Landing />);
const text = html
  .replace(/<!-- -->/g, "")
  .replace(/<[^>]+>/g, "")
  .replace(/&#x27;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&amp;/g, "&");

describe("landing page", () => {
  it("leads with the headline", () => {
    expect(html).toMatch(/Fund your next.*training run/s);
  });

  it("says where the money goes in the tagline", () => {
    expect(text).toContain("Every contribution goes straight to your Stripe account");
  });

  it("says anyone can chip in", () => {
    expect(text).toContain("Anyone can chip in, whether they're friends, followers or strangers!");
  });

  it("has a labelled people search and a log-in button in the nav", () => {
    expect(html).toContain('<label for="q" class="sr">Search people</label>');
    expect(html).toMatch(/<button[^>]*aria-label="Log in or sign up"/);
  });

  it("has the claim-your-link form with a visible label", () => {
    expect(html).toContain('<label for="handle">buymeagpu.com/</label>');
    expect(html).toMatch(/<input[^>]*id="handle"/);
    expect(html).toContain("Start my GPU goal");
  });

  it("renders the sign-in dialog closed, with GitHub, Google and a labelled email field", () => {
    expect(html).toMatch(/<dialog[^>]*class="auth"/);
    expect(html).not.toMatch(/<dialog[^>]*\sopen/);
    expect(text).toContain("Continue with GitHub");
    expect(text).toContain("Continue with Google");
    expect(html).toContain('<label for="auth-email">Email</label>');
  });

  it("labels every field in the goal preview", () => {
    expect(html).toContain('<label for="g-name">');
    expect(html).toContain('<label for="g-note">');
    expect(html).toContain('<label for="custom">');
  });

  it("shows what the default $25 covers", () => {
    expect(text).toContain("$25 covers 1.3% of the card");
  });

  it("shows the Markdown badge for yourname by default", () => {
    expect(text).toContain("[![Buy me a GPU](https://buymeagpu.com/badge/yourname.svg)](https://buymeagpu.com/yourname)");
  });

  it("has no parody wording left", () => {
    expect(html.toLowerCase()).not.toContain("parody");
    expect(html).not.toContain("business quarters");
  });
});

describe("meta", () => {
  it("sets the title, description and share tags", () => {
    const tags = meta();
    expect(tags).toContainEqual({ title: "Buy me a GPU: fund your next GPU" });
    expect(tags).toContainEqual(expect.objectContaining({ property: "og:image" }));
    expect(tags).toContainEqual(expect.objectContaining({ name: "description" }));
  });
});
