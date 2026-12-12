import { problem } from "~/lib/problem";
import type { EventOutcome } from "./payments";

export type WebhookDeps = {
  /** Returns the event when the signature verifies, else null. */
  verify: (body: string, signature: string | null) => Promise<unknown | null>;
  apply: (event: unknown) => Promise<EventOutcome>;
};

/** POST /api/stripe/webhook: verify, apply once, and let Stripe retry on a server error. */
export async function handleStripeWebhook(body: string, signature: string | null, deps: WebhookDeps): Promise<Response> {
  const event = await deps.verify(body, signature);
  if (event === null) {
    return problem({
      status: 400,
      title: "Invalid signature",
      detail: "The Stripe-Signature header did not verify.",
      type: "https://buymeagpu.com/problems/invalid-signature",
    });
  }
  try {
    const outcome = await deps.apply(event);
    return Response.json({ received: true, outcome });
  } catch (err) {
    console.error("stripe webhook: failed to apply event", err);
    return problem({ status: 500, title: "Event not applied", detail: "The event could not be saved. Stripe will send it again." });
  }
}
