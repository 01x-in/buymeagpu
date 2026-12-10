import { createRequestHandler } from "react-router";
import { getDb } from "../app/db/client";
import { d1PricesRepo } from "../app/db/repo.server";
import { configuredPriceSources } from "../app/server/price-sources.server";
import { runPriceCheck } from "../app/server/prices";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request) {
    return requestHandler(request);
  },

  /** The daily price check (cron in wrangler.jsonc). */
  async scheduled(controller, env, ctx) {
    const sources = configuredPriceSources(env);
    if (sources.length === 0) {
      console.log("price check: no price sources configured; prices stay as they are");
      return;
    }
    ctx.waitUntil(
      runPriceCheck(d1PricesRepo(getDb(env.DB)), sources, controller.scheduledTime).then((report) =>
        console.log("price check", JSON.stringify(report)),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
