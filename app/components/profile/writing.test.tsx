import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chartDecimals, TrackerChart } from "./writing";

describe("chart labels", () => {
  it("keep enough decimals for neighbouring ticks to differ", () => {
    expect(chartDecimals(0, 100)).toBe(0);
    expect(chartDecimals(0.5, 1)).toBe(2);
    expect(chartDecimals(0, 0.001)).toBe(5);
    expect(chartDecimals(3, 3)).toBe(1);
  });

  it("shows a small range's ticks and last values instead of rounding them to 0", () => {
    const html = renderToString(
      <TrackerChart chart={{ source: "wandb", repo: "lab/run", title: "Loss", min: 0, max: 0.001, series: [{ label: "val", values: [0.0001, 0.0009] }] }} />,
    );
    const ticks = [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).slice(0, 4);
    expect(ticks).toEqual(["0.001", "0.00067", "0.00033", "0"]);
    expect(html).toContain("val 0.0009");
  });
});
