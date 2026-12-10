import { count } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { getDb } from "~/db/client";
import { gpus } from "~/db/schema";
import { healthResponse } from "~/lib/health";

/** GET /healthz: the Worker is up and D1 answers. */
export async function loader(): Promise<Response> {
  return healthResponse(async () => {
    const [row] = await getDb(env.DB).select({ n: count() }).from(gpus);
    return row?.n ?? 0;
  });
}
