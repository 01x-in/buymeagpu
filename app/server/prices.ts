import { z } from "zod";

export type CatalogGpu = { id: string; name: string; listPriceCents: number; currentPriceCents: number; bestbuySku: string | null };
export type PriceQuote = { priceCents: number; source: string };

/** One place a price can come from. Returns null when it has no price for this card today; throws on a real failure. */
export interface PriceSource {
  name: string;
  getPrice(gpu: CatalogGpu): Promise<PriceQuote | null>;
}

export interface PricesRepo {
  listActiveGpus(): Promise<CatalogGpu[]>;
  /** Records the check, sets the card's current price, and moves active goals for the card to it, in one transaction. */
  savePrice(gpuId: string, quote: PriceQuote, at: number): Promise<void>;
}

export type PriceCheckReport = {
  checked: number;
  updated: string[];
  skipped: Array<{ gpuId: string; reason: "no-price" | "out-of-range" }>;
  errors: Array<{ gpuId: string; source: string; message: string }>;
};

/** A quote outside half to double the list price is treated as bad data rather than a real price. */
function plausible(quote: PriceQuote, gpu: CatalogGpu): boolean {
  return Number.isInteger(quote.priceCents) && quote.priceCents >= gpu.listPriceCents / 2 && quote.priceCents <= gpu.listPriceCents * 2;
}

/** The daily check: the lowest plausible quote for each card is saved; a card with none keeps its last price and date. */
export async function runPriceCheck(repo: PricesRepo, sources: readonly PriceSource[], now: number): Promise<PriceCheckReport> {
  const report: PriceCheckReport = { checked: 0, updated: [], skipped: [], errors: [] };
  for (const gpu of await repo.listActiveGpus()) {
    report.checked++;
    const quotes: PriceQuote[] = [];
    for (const source of sources) {
      try {
        const quote = await source.getPrice(gpu);
        if (quote) quotes.push(quote);
      } catch (err) {
        report.errors.push({ gpuId: gpu.id, source: source.name, message: err instanceof Error ? err.message : String(err) });
      }
    }
    if (quotes.length === 0) {
      if (!report.errors.some((e) => e.gpuId === gpu.id)) report.skipped.push({ gpuId: gpu.id, reason: "no-price" });
      continue;
    }
    const good = quotes.filter((q) => plausible(q, gpu));
    const best = good.sort((a, b) => a.priceCents - b.priceCents)[0];
    if (!best) {
      report.skipped.push({ gpuId: gpu.id, reason: "out-of-range" });
      continue;
    }
    await repo.savePrice(gpu.id, best, now);
    report.updated.push(gpu.id);
  }
  return report;
}

// ---- Best Buy Products API ----

const bestBuyAnswer = z.object({
  products: z.array(z.object({ sku: z.number(), salePrice: z.number().positive(), onlineAvailability: z.boolean() })),
});

/** Best Buy's Products API (US). Needs an API key and a Best Buy SKU on the card. */
export function bestBuySource(apiKey: string, fetchFn: typeof fetch = fetch): PriceSource {
  return {
    name: "bestbuy",
    async getPrice(gpu) {
      if (!gpu.bestbuySku) return null;
      const sku = encodeURIComponent(gpu.bestbuySku);
      const url = `https://api.bestbuy.com/v1/products(sku=${sku})?apiKey=${encodeURIComponent(apiKey)}&format=json&show=sku,salePrice,onlineAvailability`;
      const res = await fetchFn(url);
      if (!res.ok) throw new Error(`Best Buy answered ${res.status}`);
      const parsed = bestBuyAnswer.safeParse(await res.json());
      if (!parsed.success) throw new Error("Best Buy sent an unexpected answer");
      const product = parsed.data.products[0];
      if (!product?.onlineAvailability) return null;
      return { priceCents: Math.round(product.salePrice * 100), source: "bestbuy" };
    },
  };
}

// ---- history ----

export type PriceSummary = { lowestCents: number; highestCents: number; checks: number; since: number };

export function priceSummary(rows: ReadonlyArray<{ priceCents: number; checkedAt: number }>): PriceSummary | null {
  if (rows.length === 0) return null;
  const prices = rows.map((r) => r.priceCents);
  return {
    lowestCents: Math.min(...prices),
    highestCents: Math.max(...prices),
    checks: rows.length,
    since: Math.min(...rows.map((r) => r.checkedAt)),
  };
}
