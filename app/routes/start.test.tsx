import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { claimErrorMessage, StartPage } from "./start";

function render(props: Parameters<typeof StartPage>[0]): { html: string; text: string } {
  const Stub = createRoutesStub([{ path: "/start", Component: () => <StartPage {...props} /> }]);
  const html = renderToString(<Stub initialEntries={["/start"]} />);
  const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
  return { html, text };
}

describe("start page, signed out", () => {
  const { html, text } = render({ signedIn: false, handle: "tina", error: null });

  it("names the handle being claimed", () => {
    expect(text).toContain("Claim buymeagpu.com/tina");
  });

  it("offers sign-up and opens the dialog for that handle", () => {
    expect(text).toContain("Sign up to claim it");
    expect(html).toMatch(/<dialog[^>]*class="auth"/);
  });

  it("falls back to a general heading with no handle", () => {
    expect(render({ signedIn: false, handle: "", error: null }).text).toContain("Start your GPU goal");
  });
});

describe("start page, signed in", () => {
  it("shows the claim form posting to this page, prefilled", () => {
    const { html } = render({ signedIn: true, handle: "tina", error: null });
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toMatch(/<input[^>]*name="handle"[^>]*value="tina"|<input[^>]*value="tina"[^>]*name="handle"/);
    expect(html).toContain('<label for="claim-handle">buymeagpu.com/</label>');
  });

  it("shows the error from the last attempt", () => {
    const { text } = render({ signedIn: true, handle: "tina", error: "That name is taken. Try another." });
    expect(text).toContain("That name is taken. Try another.");
  });
});

describe("claimErrorMessage", () => {
  it("says plainly why a handle was refused", () => {
    expect(claimErrorMessage("taken")).toBe("That name is taken. Try another.");
    expect(claimErrorMessage("reserved")).toBe("That name is used by the site. Try another.");
    expect(claimErrorMessage("too-short")).toBe("Use at least 3 characters.");
    expect(claimErrorMessage("empty")).toBe("Write the name you want after buymeagpu.com/, using letters, numbers, - or _.");
  });
});
