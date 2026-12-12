import Stripe from "stripe";
import { z } from "zod";
import type { StripeGateway } from "./payments";

const stripeEnv = z.object({
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
});

export type StripeEnv = z.infer<typeof stripeEnv>;

/** Whether both Stripe secrets are set, without logging; for pages deciding what to show. */
export function isStripeConfigured(env: unknown): boolean {
  return stripeEnv.safeParse(env).success;
}

/** The Stripe secrets from the Worker's environment, or null when they are not set (logged once per call). */
export function readStripeEnv(env: unknown): StripeEnv | null {
  const parsed = stripeEnv.safeParse(env);
  if (!parsed.success) {
    console.error("Stripe is not configured: set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.");
    return null;
  }
  return parsed.data;
}

function client(secretKey: string): Stripe {
  return new Stripe(secretKey, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 2 });
}

export function stripeGateway(secretKey: string): StripeGateway {
  const stripe = client(secretKey);
  return {
    async createCheckoutSession(p) {
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: p.amountCents, product_data: { name: p.productName } } }],
          success_url: p.successUrl,
          cancel_url: p.cancelUrl,
          metadata: p.metadata,
          payment_intent_data: { metadata: p.metadata },
        },
        { stripeAccount: p.accountId },
      );
      if (!session.url) throw new Error("Stripe returned a Checkout Session without a URL");
      return { id: session.id, url: session.url };
    },
    async createExpressAccount(country, idempotencyKey) {
      const account = await stripe.accounts.create(
        { type: "express", country, capabilities: { card_payments: { requested: true }, transfers: { requested: true } } },
        { idempotencyKey },
      );
      return { id: account.id };
    },
    async createAccountLink(accountId, refreshUrl, returnUrl) {
      const link = await stripe.accountLinks.create({ account: accountId, refresh_url: refreshUrl, return_url: returnUrl, type: "account_onboarding" });
      return link.url;
    },
    async findCheckoutSessionId(accountId, paymentIntentId) {
      const page = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 1 }, { stripeAccount: accountId });
      return page.data[0]?.id ?? null;
    },
    async retrieveAccountStatus(accountId) {
      const account = await stripe.accounts.retrieve(accountId);
      return { chargesEnabled: account.charges_enabled ?? false, payoutsEnabled: account.payouts_enabled ?? false };
    },
    async listSupportedCountries() {
      const ids: string[] = [];
      for await (const spec of stripe.countrySpecs.list({ limit: 100 })) ids.push(spec.id);
      return ids;
    },
  };
}

/** Checks the Stripe-Signature header and returns the event payload, or null when it doesn't verify. */
export async function verifyStripeEvent(secretKey: string, webhookSecret: string, body: string, signature: string | null): Promise<unknown | null> {
  if (!signature) return null;
  try {
    return await client(secretKey).webhooks.constructEventAsync(body, signature, webhookSecret, undefined, Stripe.createSubtleCryptoProvider());
  } catch {
    return null;
  }
}
