import { problem } from "./problem";

/** The /healthz answer. Never leaks the database error text. */
export async function healthResponse(countGpus: () => Promise<number>): Promise<Response> {
  try {
    const gpus = await countGpus();
    return Response.json({ ok: true, gpus }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error("healthz: database check failed", err);
    return problem({
      status: 503,
      title: "Database unavailable",
      detail: "The health check could not read from the database.",
      type: "https://buymeagpu.com/problems/db-unavailable",
    });
  }
}
