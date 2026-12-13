import { beforeEach, describe, expect, it } from "vitest";
import { bestBuySource, type CatalogGpu, priceSummary, type PriceSource, type PricesRepo, runPriceCheck } from "./prices";

const NOW = 1_797_000_000_000;
const DAY = 86_400_000;

type Saved = { gpuId: string; priceCents: number; source: string; at: number };

function memoryRepo(gpus: CatalogGpu[]): PricesRepo & { saved: Saved[] } {
  const saved: Saved[] = [];
  return {
    saved,
    async listActiveGpus() { return gpus; },
    async savePrice(gpuId, quote, at) { saved.push({ gpuId, priceCents: quote.priceCents, source: quote.source, at }); },
  };
}

const rtx: CatalogGpu = { id: "rtx-5090", name: "GeForce RTX 5090", listPriceCents: 199_900, currentPriceCents: 199_900, bestbuySku: "6614151" };
const arc: CatalogGpu = { id: "arc-b580", name: "Arc B580", listPriceCents: 24_900, currentPriceCents: 24_900, bestbuySku: null };

function source(name: string, prices: Record<string, number | null | Error>): PriceSource {
  return {
    name,
    async getPrice(gpu) {
      const p = prices[gpu.id];
      if (p instanceof Error) throw p;
      return p == null ? null : { priceCents: p, source: name };
    },
  };
}

let repo: ReturnType<typeof memoryRepo>;
beforeEach(() => {
  repo = memoryRepo([rtx, arc]);
});

describe("runPriceCheck", () => {
  it("saves the lowest quote across sources for each card", async () => {
    const report = await runPriceCheck(repo, [source("a", { "rtx-5090": 189_900 }), source("b", { "rtx-5090": 194_900, "arc-b580": 23_900 })], NOW);
    expect(repo.saved).toEqual([
      { gpuId: "rtx-5090", priceCents: 189_900, source: "a", at: NOW },
      { gpuId: "arc-b580", priceCents: 23_900, source: "b", at: NOW },
    ]);
    expect(report).toEqual({ checked: 2, updated: ["rtx-5090", "arc-b580"], skipped: [], errors: [] });
  });

  it("keeps the last price when no source has one", async () => {
    const report = await runPriceCheck(repo, [source("a", {})], NOW);
    expect(repo.saved).toEqual([]);
    expect(report.skipped).toEqual([
      { gpuId: "rtx-5090", reason: "no-price" },
      { gpuId: "arc-b580", reason: "no-price" },
    ]);
  });

  it("skips a quote far from the list price as suspect data", async () => {
    const report = await runPriceCheck(repo, [source("a", { "rtx-5090": 19_990, "arc-b580": 60_000 })], NOW);
    expect(repo.saved).toEqual([]);
    expect(report.skipped).toEqual([
      { gpuId: "rtx-5090", reason: "out-of-range" },
      { gpuId: "arc-b580", reason: "out-of-range" },
    ]);
  });

  it("carries on when a source fails, and reports it", async () => {
    const report = await runPriceCheck(repo, [source("broken", { "rtx-5090": new Error("503") }), source("b", { "rtx-5090": 195_000 })], NOW);
    expect(repo.saved).toEqual([{ gpuId: "rtx-5090", priceCents: 195_000, source: "b", at: NOW }]);
    expect(report.errors).toEqual([{ gpuId: "rtx-5090", source: "broken", message: "503" }]);
  });

  it("refuses a quote that isn't whole positive cents", async () => {
    // 189,900.5¢ sits inside the half-to-double band around the 199,900¢ list price: only the fraction is wrong.
    const report = await runPriceCheck(repo, [source("a", { "rtx-5090": 189_900.5, "arc-b580": -100 })], NOW);
    expect(repo.saved).toEqual([]);
    expect(report.skipped).toEqual([
      { gpuId: "rtx-5090", reason: "out-of-range" },
      { gpuId: "arc-b580", reason: "out-of-range" },
    ]);
  });
});

describe("bestBuySource", () => {
  function fakeFetch(body: unknown, status = 200): { fetch: typeof fetch; urls: string[] } {
    const urls: string[] = [];
    return {
      urls,
      fetch: (async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      }) as typeof fetch,
    };
  }

  it("looks the card up by SKU and returns the sale price in cents", async () => {
    const f = fakeFetch({ products: [{ sku: 6614151, salePrice: 1899.99, onlineAvailability: true }] });
    const quote = await bestBuySource("KEY", f.fetch).getPrice(rtx);
    expect(quote).toEqual({ priceCents: 189_999, source: "bestbuy" });
    expect(f.urls[0]).toBe("https://api.bestbuy.com/v1/products(sku=6614151)?apiKey=KEY&format=json&show=sku,salePrice,onlineAvailability");
  });

  it("skips a card with no SKU without calling Best Buy", async () => {
    const f = fakeFetch({ products: [] });
    expect(await bestBuySource("KEY", f.fetch).getPrice(arc)).toBeNull();
    expect(f.urls).toEqual([]);
  });

  it("returns nothing when the card isn't available online or isn't found", async () => {
    expect(await bestBuySource("KEY", fakeFetch({ products: [{ sku: 6614151, salePrice: 1899.99, onlineAvailability: false }] }).fetch).getPrice(rtx)).toBeNull();
    expect(await bestBuySource("KEY", fakeFetch({ products: [] }).fetch).getPrice(rtx)).toBeNull();
  });

  it("throws on an HTTP error or an unexpected answer, so the check reports it", async () => {
    await expect(bestBuySource("KEY", fakeFetch({}, 503).fetch).getPrice(rtx)).rejects.toThrow("Best Buy answered 503");
    await expect(bestBuySource("KEY", fakeFetch({ nope: 1 }).fetch).getPrice(rtx)).rejects.toThrow("Best Buy sent an unexpected answer");
  });
});

describe("priceSummary", () => {
  it("gives the lowest and highest price over the window, and the first and last check", () => {
    const rows = [
      { priceCents: 199_900, checkedAt: NOW - 20 * DAY },
      { priceCents: 189_900, checkedAt: NOW - 10 * DAY },
      { priceCents: 194_900, checkedAt: NOW - 1 * DAY },
    ];
    expect(priceSummary(rows)).toEqual({ lowestCents: 189_900, highestCents: 199_900, checks: 3, since: NOW - 20 * DAY });
  });

  it("is null with no checks", () => {
    expect(priceSummary([])).toBeNull();
  });
});
