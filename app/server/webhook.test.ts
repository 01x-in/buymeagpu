import { describe, expect, it } from "vitest";
import { handleStripeWebhook } from "./webhook";

const event = { id: "evt_1", type: "account.updated", data: { object: { id: "acct_1", charges_enabled: true } } };

describe("handleStripeWebhook", () => {
  it("answers 400 with a problem document when the signature doesn't verify", async () => {
    const res = await handleStripeWebhook("{}", "bad", { verify: async () => null, apply: async () => "applied" });
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
  });

  it("applies a verified event and answers 200 with the outcome", async () => {
    const seen: unknown[] = [];
    const res = await handleStripeWebhook(JSON.stringify(event), "sig", {
      verify: async () => event,
      apply: async (e) => {
        seen.push(e);
        return "applied";
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "applied" });
    expect(seen).toEqual([event]);
  });

  it("answers 500 when applying fails, so Stripe sends the event again", async () => {
    const res = await handleStripeWebhook("{}", "sig", {
      verify: async () => event,
      apply: async () => {
        throw new Error("D1 down");
      },
    });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("D1 down");
  });
});
