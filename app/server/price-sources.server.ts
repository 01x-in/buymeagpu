import { z } from "zod";
import { bestBuySource, type PriceSource } from "./prices";

const priceEnv = z.object({ BESTBUY_API_KEY: z.string().min(1).optional() });

/** The price sources this deployment has keys for. None means the catalog keeps its last prices. */
export function configuredPriceSources(env: unknown): PriceSource[] {
  const parsed = priceEnv.safeParse(env);
  const sources: PriceSource[] = [];
  if (parsed.success && parsed.data.BESTBUY_API_KEY) sources.push(bestBuySource(parsed.data.BESTBUY_API_KEY));
  return sources;
}
