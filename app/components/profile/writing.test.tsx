import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chartDecimals, TrackerChart } from "./writing";

/** The text of each entry in the chart's visible legend. */
function legend(html: string): string[] {
  const box = /<div class="wb__legend"[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? "";
  return [...box.matchAll(/<span[^>]*>(.*?)<\/span>/g)].map((m) => (m[1] ?? "").replace(/<!-- -->/g, ""));
}

describe("chart labels", () => {
  it("keep enough decimals for neighbouring ticks to differ", () => {
    expect(chartDecimals(0, 100)).toBe(0);
    expect(chartDecimals(0.5, 1)).toBe(2);
    expect(chartDecimals(0, 0.001)).toBe(5);
    expect(chartDecimals(3, 3)).toBe(1);
  });

  it("keep real decimals when a set min sits above the data, so the range runs backwards", () => {
    expect(chartDecimals(5, 2.75)).toBe(2);
    const html = renderToString(<TrackerChart chart={{ source: "wandb", repo: "lab/run", title: "Loss", min: 5, series: [{ label: "val", values: [1.25, 2.75] }] }} />);
    expect(legend(html)).toEqual(["val 2.75"]);
  });

  it("shows a small range's ticks and last values instead of rounding them to 0", () => {
    const html = renderToString(
      <TrackerChart chart={{ source: "wandb", repo: "lab/run", title: "Loss", min: 0, max: 0.001, series: [{ label: "val", values: [0.0001, 0.0009] }] }} />,
    );
    const ticks = [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).slice(0, 4);
    expect(ticks).toEqual(["0.001", "0.00067", "0.00033", "0"]);
    // The visible legend, not the aria-label, which carries the same words.
    expect(legend(html)).toEqual(["val 0.0009"]);
  });
});
