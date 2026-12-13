import { describe, expect, it } from "vitest";
import { badgeFor, badgeHandle, badgeResponse } from "./badge-response";

describe("badgeHandle", () => {
  it("reads the handle from tina.svg", () => {
    expect(badgeHandle("tina.svg")).toBe("tina");
    expect(badgeHandle("Tina.svg")).toBe("tina");
  });

  it("refuses anything that isn't a .svg", () => {
    expect(badgeHandle("tina.png")).toBeNull();
    expect(badgeHandle("tina")).toBeNull();
    expect(badgeHandle(".svg")).toBeNull();
  });
});

describe("badgeResponse", () => {
  it("serves an SVG that GitHub and the edge may cache for five minutes", async () => {
    const res = badgeResponse({ gpuName: "GeForce RTX 5090", raisedCents: 124_000, targetCents: 199_900 });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await res.text()).toContain("RTX 5090 · 62%");
  });

  it("still answers 200 with a 'no goal yet' badge, so a README never shows a broken image", async () => {
    const res = badgeResponse(null);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("no goal yet");
  });
});

describe("badgeFor", () => {
  const goal = { gpuName: "GeForce RTX 5090", raisedCents: 50_000, targetCents: 199_900 };
  const lookup = {
    goal: async (h: string) => (h === "tina" ? goal : null),
    movedTo: async (h: string) => (h === "tina-old" ? "tina" : null),
  };

  it("sends an old badge link on to the new one while the page redirect lasts, uncached", async () => {
    const res = await badgeFor(lookup, "tina-old");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/badge/tina.svg");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("draws the badge for a current handle, and the empty badge for an unknown one", async () => {
    expect((await badgeFor(lookup, "tina")).status).toBe(200);
    expect(await (await badgeFor(lookup, "tina")).text()).toBe(await badgeResponse(goal).text());
    const unknown = await badgeFor(lookup, "nobody");
    expect(unknown.status).toBe(200);
    expect(await unknown.text()).toBe(await badgeResponse(null).text());
  });
});
