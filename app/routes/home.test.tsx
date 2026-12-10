import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Landing, meta } from "./home";

const html = renderToString(<Landing />);

describe("landing page", () => {
  it("leads with the headline", () => {
    expect(html).toMatch(/Fund your next.*training run/s);
  });

  it("has the claim-your-link form with a visible label", () => {
    expect(html).toContain('<label for="handle">buymeagpu.com/</label>');
    expect(html).toMatch(/<input[^>]*id="handle"/);
    expect(html).toContain("Start my GPU goal");
  });

  it("labels every field in the goal preview", () => {
    expect(html).toContain('<label for="g-name">');
    expect(html).toContain('<label for="g-note">');
    expect(html).toContain('<label for="custom">');
  });

  it("shows what the default $25 covers", () => {
    expect(html).toContain("$25 covers 1.3% of the card");
  });

  it("shows the Markdown badge for yourname by default", () => {
    const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");
    expect(text).toContain("[![Buy me a GPU](https://buymeagpu.com/badge/yourname.svg)](https://buymeagpu.com/yourname)");
  });

  it("says anyone who backs your work can chip in", () => {
    expect(html).toContain("Accept GPU money from anyone who backs your work.");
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
