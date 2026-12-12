import { z } from "zod";

export const MIN_CHIP_IN_CENTS = 100;
export const MAX_CHIP_IN_CENTS = 1_000_000;

export type ContributionStatus = "pending" | "succeeded" | "failed" | "refunded" | "disputed";

export type ContributionRow = {
  id: string;
  goalId: string;
  amountCents: number;
  currency: "usd";
  supporterName: string | null;
  note: string | null;
  stripeCheckoutSessionId: string;
  stripePaymentIntentId: string | null;
  status: ContributionStatus;
  createdAt: number;
};

/** Everything the public goal page and checkout need about one handle's active goal. */
export type GoalPage = {
  userId: string;
  handle: string;
  goalId: string;
  gpuName: string;
  targetCents: number;
  raisedCents: number;
  stripeAccountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
};

export type ContributionLookup = { sessionId: string } | { paymentIntentId: string };

export type AccountStatus = { chargesEnabled: boolean; payoutsEnabled: boolean };

export interface PaymentsRepo {
  findGoalPage(handle: string): Promise<GoalPage | null>;
  insertContribution(row: ContributionRow): Promise<void>;
  /**
   * Moves a contribution from one of `from` to `to`, and adds (+1) or subtracts (-1) its amount on the goal,
   * all in one transaction. Returns null, and changes nothing, when no contribution matches in one of `from`.
   */
  transitionContribution(
    where: ContributionLookup,
    from: ContributionStatus[],
    to: ContributionStatus,
    opts: { paymentIntentId?: string; raisedSign: 1 | -1 | 0 },
  ): Promise<{ goalId: string; amountCents: number } | null>;
  /** Saves the payment intent on a contribution that doesn't have one yet. */
  attachPaymentIntent(sessionId: string, paymentIntentId: string): Promise<void>;
  hasEvent(id: string): Promise<boolean>;
  recordEvent(id: string, type: string): Promise<void>;
  /** Stores the account's status unless a newer one (by Stripe's event time) is already stored. */
  setAccountStatus(accountId: string, status: AccountStatus, at: number): Promise<void>;
  findStripeAccount(userId: string): Promise<{ userId: string; accountId: string | null; country: string | null } | null>;
  /** Saves the account only if the profile has none, and returns the account the profile ends up with. */
  saveStripeAccountIfNone(userId: string, accountId: string, country: string): Promise<string>;
}

export type CheckoutSessionParams = {
  accountId: string;
  amountCents: number;
  productName: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
};

/** The few Stripe calls we make; the real one is app/server/stripe.server.ts. */
export interface StripeGateway {
  createCheckoutSession(params: CheckoutSessionParams): Promise<{ id: string; url: string }>;
  /** The same idempotency key returns the same account, so two clicks never make two accounts. */
  createExpressAccount(country: string, idempotencyKey: string): Promise<{ id: string }>;
  createAccountLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string>;
  /** ISO codes of the countries where Stripe can open an account. */
  listSupportedCountries(): Promise<string[]>;
  /** The Checkout Session that created a payment intent on a connected account, if any. */
  findCheckoutSessionId(accountId: string, paymentIntentId: string): Promise<string | null>;
  /** The account's status as Stripe has it now. */
  retrieveAccountStatus(accountId: string): Promise<AccountStatus>;
}

// ---- chip-in form ----

export type ChipIn = { handle: string; amountCents: number; supporterName: string | null; note: string | null };
export type ChipInParse = { ok: true; value: ChipIn } | { ok: false; field: "handle" | "amount" | "name" | "note" };

const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((s) => (s ?? "").trim())
    .pipe(z.string().max(max))
    .transform((s) => (s === "" ? null : s));

const chipInSchema = z.object({
  handle: z.string().trim().min(1).max(30),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,5}$/)
    .transform((s) => Number.parseInt(s, 10) * 100)
    .pipe(z.number().int().min(MIN_CHIP_IN_CENTS).max(MAX_CHIP_IN_CENTS)),
  name: optionalText(60),
  note: optionalText(280),
});

export function parseChipIn(form: Record<string, unknown>): ChipInParse {
  const result = chipInSchema.safeParse(form);
  if (!result.success) {
    const field = result.error.issues[0]?.path[0];
    return { ok: false, field: field === "handle" || field === "name" || field === "note" ? field : "amount" };
  }
  const { handle, amount, name, note } = result.data;
  return { ok: true, value: { handle, amountCents: amount, supporterName: name, note } };
}

// ---- checkout ----

/** Money is taken only when the creator's Stripe account can both take payments and pay them out. */
export function acceptsPayments<T extends Pick<GoalPage, "stripeAccountId" | "chargesEnabled" | "payoutsEnabled">>(
  page: T,
): page is T & { stripeAccountId: string } {
  return page.stripeAccountId !== null && page.chargesEnabled && page.payoutsEnabled;
}

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: "no-goal" | "not-accepting" };

/** A Checkout Session on the creator's own Stripe account (direct charge), and a pending contribution. */
export async function startCheckout(
  repo: PaymentsRepo,
  stripe: StripeGateway,
  input: ChipIn,
  origin: string,
  now: number,
): Promise<CheckoutResult> {
  const page = await repo.findGoalPage(input.handle);
  if (!page) return { ok: false, reason: "no-goal" };
  if (!acceptsPayments(page)) return { ok: false, reason: "not-accepting" };

  const session = await stripe.createCheckoutSession({
    accountId: page.stripeAccountId,
    amountCents: input.amountCents,
    productName: `Toward a ${page.gpuName} for ${page.handle}`,
    successUrl: `${origin}/${page.handle}/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/${page.handle}`,
    metadata: { goal_id: page.goalId, handle: page.handle },
  });

  await repo.insertContribution({
    id: crypto.randomUUID(),
    goalId: page.goalId,
    amountCents: input.amountCents,
    currency: "usd",
    supporterName: input.supporterName,
    note: input.note,
    stripeCheckoutSessionId: session.id,
    stripePaymentIntentId: null,
    status: "pending",
    createdAt: now,
  });
  return { ok: true, url: session.url };
}

// ---- webhooks ----

const paymentIntentId = z.union([z.string(), z.object({ id: z.string() })]).transform((v) => (typeof v === "string" ? v : v.id));

const sessionObject = z.object({ id: z.string(), payment_intent: paymentIntentId.nullable(), payment_status: z.string() });
const base = { id: z.string(), created: z.number(), account: z.string().optional() };

const stripeEventSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("checkout.session.completed"), data: z.object({ object: sessionObject }) }),
  z.object({ ...base, type: z.literal("checkout.session.async_payment_succeeded"), data: z.object({ object: sessionObject }) }),
  z.object({ ...base, type: z.literal("checkout.session.async_payment_failed"), data: z.object({ object: sessionObject }) }),
  z.object({ ...base, type: z.literal("charge.refunded"), data: z.object({ object: z.object({ payment_intent: paymentIntentId, refunded: z.boolean() }) }) }),
  z.object({ ...base, type: z.literal("charge.dispute.created"), data: z.object({ object: z.object({ payment_intent: paymentIntentId }) }) }),
  z.object({
    ...base,
    type: z.literal("account.updated"),
    data: z.object({ object: z.object({ id: z.string(), charges_enabled: z.boolean(), payouts_enabled: z.boolean() }) }),
  }),
]);

type StripeEvent = z.infer<typeof stripeEventSchema>;

export type EventOutcome = "applied" | "duplicate" | "ignored";

/**
 * Apply one verified Stripe event. Every change is conditional on the contribution's current status, so
 * applying an event twice, or two events for the same payment at once, never counts money twice. The event
 * id is recorded only after the change succeeds, so a failure leaves it for Stripe's retry.
 */
export async function applyStripeEvent(repo: PaymentsRepo, stripe: StripeGateway, raw: unknown): Promise<EventOutcome> {
  const parsed = stripeEventSchema.safeParse(raw);
  if (!parsed.success) return "ignored";
  const event = parsed.data;
  if (event.type === "charge.refunded" && !event.data.object.refunded) return "ignored";
  if (await repo.hasEvent(event.id)) return "duplicate";
  await apply(repo, stripe, event);
  await repo.recordEvent(event.id, event.type);
  return "applied";
}

async function apply(repo: PaymentsRepo, stripe: StripeGateway, event: StripeEvent): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object;
      const pi = s.payment_intent ?? undefined;
      if (s.payment_status !== "paid") {
        // A delayed payment method: stays pending until async_payment_succeeded or _failed.
        if (pi) await repo.attachPaymentIntent(s.id, pi);
        return;
      }
      await repo.transitionContribution({ sessionId: s.id }, ["pending"], "succeeded", { paymentIntentId: pi, raisedSign: 1 });
      return;
    }
    case "checkout.session.async_payment_failed":
      await repo.transitionContribution({ sessionId: event.data.object.id }, ["pending"], "failed", { raisedSign: 0 });
      return;
    case "charge.refunded":
    case "charge.dispute.created": {
      const to = event.type === "charge.refunded" ? "refunded" : "disputed";
      const pi = event.data.object.payment_intent;
      // Counted already: take it back off the goal.
      if (await repo.transitionContribution({ paymentIntentId: pi }, ["succeeded"], to, { raisedSign: -1 })) return;
      // Not confirmed yet (the refund came first): find its session, so the later "paid" event can't count it.
      if (event.account) {
        const sessionId = await stripe.findCheckoutSessionId(event.account, pi);
        if (sessionId) await repo.attachPaymentIntent(sessionId, pi);
      }
      if (await repo.transitionContribution({ paymentIntentId: pi }, ["pending"], to, { raisedSign: 0 })) return;
      // The payment was confirmed while we were matching it: it is counted now, so take it back off.
      await repo.transitionContribution({ paymentIntentId: pi }, ["succeeded"], to, { raisedSign: -1 });
      return;
    }
    case "account.updated": {
      // Read the status now rather than trust the snapshot: two updates in the same second can arrive in any order.
      const accountId = event.data.object.id;
      await repo.setAccountStatus(accountId, await stripe.retrieveAccountStatus(accountId), event.created);
      return;
    }
  }
}

// ---- Stripe Connect onboarding ----

export type ConnectResult = { ok: true; url: string } | { ok: false; reason: "no-profile" | "unsupported-country" };

/** Create (once) the creator's Express account and return the link to Stripe's onboarding. */
export async function connectStripe(
  repo: PaymentsRepo,
  stripe: StripeGateway,
  userId: string,
  countryInput: string,
  origin: string,
): Promise<ConnectResult> {
  const existing = await repo.findStripeAccount(userId);
  if (!existing) return { ok: false, reason: "no-profile" };

  let accountId = existing.accountId;
  if (!accountId) {
    const country = countryInput.trim().toUpperCase();
    const supported = await stripe.listSupportedCountries();
    if (!supported.includes(country)) return { ok: false, reason: "unsupported-country" };
    // The key includes the country: a retry with the same country gets the same account back, and another country never reuses the key.
    const created = await stripe.createExpressAccount(country, `express-account-${userId}-${country}`);
    accountId = await repo.saveStripeAccountIfNone(userId, created.id, country);
  }

  const url = await stripe.createAccountLink(accountId, `${origin}/dashboard/stripe/refresh`, `${origin}/dashboard/stripe/return`);
  return { ok: true, url };
}
