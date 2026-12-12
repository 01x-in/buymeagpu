import { describe, expect, it } from "vitest";
import { badgeSvg, fundedPercent, shortGpuName } from "./badge";

describe("shortGpuName", () => {
  it("drops the product line so the badge stays short", () => {
    expect(shortGpuName("GeForce RTX 5090")).toBe("RTX 5090");
    expect(shortGpuName("Radeon RX 7900 XTX")).toBe("RX 7900 XTX");
    expect(shortGpuName("Arc B580")).toBe("Arc B580");
  });
});

describe("fundedPercent", () => {
  it("rounds down, so 99.6% never shows as 100%", () => {
    expect(fundedPercent(199_100, 199_900)).toBe(99);
    expect(fundedPercent(124_000, 199_900)).toBe(62);
  });

  it("stays between 0 and 100", () => {
    expect(fundedPercent(300_000, 199_900)).toBe(100);
    expect(fundedPercent(0, 199_900)).toBe(0);
    expect(fundedPercent(500, 0)).toBe(0);
  });
});

describe("badgeSvg", () => {
  const svg = badgeSvg({ gpuName: "GeForce RTX 5090", raisedCents: 124_000, targetCents: 199_900 });

  it("is a standalone SVG with an accessible title", () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<title>Buy me a GPU: RTX 5090, 62% funded</title>");
  });

  it("shows the brand, the card and the percent", () => {
    expect(svg).toContain(">buy me a GPU<");
    expect(svg).toContain(">RTX 5090 · 62%<");
  });

  it("grows with longer card names", () => {
    const long = badgeSvg({ gpuName: "Radeon RX 7900 XTX", raisedCents: 0, targetCents: 99_900 });
    const width = (s: string) => Number(s.match(/^<svg[^>]* width="(\d+)"/)?.[1]);
    expect(width(long)).toBeGreaterThan(width(svg));
  });

  it("says no goal yet when there is none", () => {
    const none = badgeSvg(null);
    expect(none).toContain(">no goal yet<");
    expect(none).toContain("<title>Buy me a GPU: no goal yet</title>");
  });

  it("escapes text so a card name can't break the SVG", () => {
    const odd = badgeSvg({ gpuName: "Card <5> & \"Co\"", raisedCents: 0, targetCents: 100 });
    expect(odd).toContain("Card &lt;5&gt; &amp; &quot;Co&quot;");
    expect(odd).not.toContain("<5>");
  });
});
