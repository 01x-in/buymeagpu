import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CatalogPage } from "./catalog";

const gpus = [
  { id: "rtx-5090", maker: "NVIDIA" as const, name: "GeForce RTX 5090", vramGb: 32, listPriceCents: 199_900, currentPriceCents: 189_900, priceSource: "list", priceCheckedAt: Date.UTC(2026, 11, 10), active: true, bestbuySku: null },
  { id: "arc-b580", maker: "Intel" as const, name: "Arc B580", vramGb: 12, listPriceCents: 24_900, currentPriceCents: 24_900, priceSource: "list", priceCheckedAt: Date.UTC(2026, 11, 10), active: true, bestbuySku: null },
];

const html = renderToString(<CatalogPage gpus={gpus} />);
const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "");

describe("catalog page", () => {
  it("has a heading that names the catalog", () => {
    expect(text).toContain("The GPU catalog");
  });

  it("lists every card with maker, memory and today's price", () => {
    expect(text).toContain("GeForce RTX 5090");
    expect(text).toContain("NVIDIA · 32 GB");
    expect(text).toContain("$1,899");
    expect(text).toContain("Arc B580");
    expect(text).toContain("$249");
  });

  it("says when the price was checked", () => {
    expect(text).toContain("Price checked Dec 10, 2026");
  });

  it("links each card to the dashboard with that same card chosen", () => {
    const cards = [...html.matchAll(/<article[^>]*>[\s\S]*?<\/article>/g)].map((m) => m[0]);
    const linkFor = (name: string) => cards.find((c) => c.includes(name))?.match(/<a[^>]*href="([^"]+)"/)?.[1];
    expect(linkFor("GeForce RTX 5090")).toBe("/dashboard?gpu=rtx-5090");
    expect(linkFor("Arc B580")).toBe("/dashboard?gpu=arc-b580");
  });

  it("says so when the catalog is empty", () => {
    const empty = renderToString(<CatalogPage gpus={[]} />);
    expect(empty).toContain("No cards in the catalog yet.");
  });
});
