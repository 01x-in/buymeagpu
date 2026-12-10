import { env } from "cloudflare:workers";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { problem } from "~/lib/problem";
import { applyStripeEvent } from "~/server/payments";
import { readStripeEnv, stripeGateway, verifyStripeEvent } from "~/server/stripe.server";
import { handleStripeWebhook } from "~/server/webhook";
import type { Route } from "./+types/api.stripe.webhook";

/** Stripe Connect webhook: receives events from creators' connected accounts and our own. */
export async function action({ request }: Route.ActionArgs): Promise<Response> {
  const keys = readStripeEnv(env);
  if (!keys) return problem({ status: 503, title: "Payments not configured", detail: "Stripe keys are not set on this deployment." });
  const repo = d1PaymentsRepo(getDb(env.DB));
  return handleStripeWebhook(await request.text(), request.headers.get("stripe-signature"), {
    verify: (body, signature) => verifyStripeEvent(keys.STRIPE_SECRET_KEY, keys.STRIPE_WEBHOOK_SECRET, body, signature),
    apply: (event) => applyStripeEvent(repo, stripeGateway(keys.STRIPE_SECRET_KEY), event),
  });
}

export function loader(): Response {
  return problem({ status: 405, title: "Method not allowed", detail: "Stripe sends events here with POST." });
}
