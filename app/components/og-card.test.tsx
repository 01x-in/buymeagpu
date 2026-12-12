import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OG_HEIGHT, OG_WIDTH, OgCard } from "./og-card";

const text = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/&#x27;/g, "'");

describe("OgCard", () => {
  it("is 1200 by 630", () => {
    expect([OG_WIDTH, OG_HEIGHT]).toEqual([1200, 630]);
  });

  it("names the person, the card, the progress and the page address", () => {
    const t = text(renderToString(<OgCard handle="tina" gpuName="GeForce RTX 5090" raisedCents={124_000} targetCents={199_900} />));
    expect(t).toContain("Help tina buy a GeForce RTX 5090");
    expect(t).toContain("$1,240 of $1,999");
    expect(t).toContain("62% funded");
    expect(t).toContain("buymeagpu.com/tina");
  });

  it("sizes the progress bar to the percent, and fills it at 100%", () => {
    expect(renderToString(<OgCard handle="tina" gpuName="X" raisedCents={124_000} targetCents={199_900} />)).toContain("width:62%");
    expect(renderToString(<OgCard handle="tina" gpuName="X" raisedCents={500_000} targetCents={199_900} />)).toContain("width:100%");
  });
});
