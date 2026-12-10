import { z } from "zod";

export const MIN_CHIP_IN_CENTS = 100;
export const MAX_CHIP_IN_CENTS = 1_000_000;

export type ContributionStatus = "pending" | "succeeded" | "refunded" | "disputed";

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
};

export type ContributionLookup = { sessionId: string } | { paymentIntentId: string };

export interface PaymentsRepo {
  findGoalPage(handle: string): Promise<GoalPage | null>;
  insertContribution(row: ContributionRow): Promise<void>;
  /** Sets the status and returns what it was before, or null when no contribution matches. */
  setContributionStatus(
    where: ContributionLookup,
    status: ContributionStatus,
    paymentIntentId?: string,
  ): Promise<{ goalId: string; amountCents: number; before: ContributionStatus } | null>;
  addRaised(goalId: string, deltaCents: number): Promise<void>;
  /** False when the event id was seen before. */
  recordEvent(id: string, type: string): Promise<boolean>;
  setChargesEnabled(accountId: string, enabled: boolean): Promise<void>;
  findStripeAccount(userId: string): Promise<{ userId: string; accountId: string | null; country: string | null } | null>;
  saveStripeAccount(userId: string, accountId: string, country: string): Promise<void>;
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
  createExpressAccount(country: string): Promise<{ id: string }>;
  createAccountLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string>;
  /** ISO codes of the countries where Stripe can open an account. */
  listSupportedCountries(): Promise<string[]>;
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
  if (!page.chargesEnabled || !page.stripeAccountId) return { ok: false, reason: "not-accepting" };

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

const stripeEventSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string(),
    type: z.literal("checkout.session.completed"),
    data: z.object({ object: z.object({ id: z.string(), payment_intent: paymentIntentId.nullable(), payment_status: z.string() }) }),
  }),
  z.object({
    id: z.string(),
    type: z.literal("charge.refunded"),
    data: z.object({ object: z.object({ payment_intent: paymentIntentId, refunded: z.boolean() }) }),
  }),
  z.object({
    id: z.string(),
    type: z.literal("charge.dispute.created"),
    data: z.object({ object: z.object({ payment_intent: paymentIntentId }) }),
  }),
  z.object({
    id: z.string(),
    type: z.literal("account.updated"),
    data: z.object({ object: z.object({ id: z.string(), charges_enabled: z.boolean() }) }),
  }),
]);

export type EventOutcome = "applied" | "duplicate" | "ignored";

/** Apply one verified Stripe event. Safe to receive the same event, or the same payment, more than once. */
export async function applyStripeEvent(repo: PaymentsRepo, raw: unknown): Promise<EventOutcome> {
  const parsed = stripeEventSchema.safeParse(raw);
  if (!parsed.success) return "ignored";
  const event = parsed.data;

  if (event.type === "checkout.session.completed" && event.data.object.payment_status !== "paid") return "ignored";
  if (event.type === "charge.refunded" && !event.data.object.refunded) return "ignored";
  if (!(await repo.recordEvent(event.id, event.type))) return "duplicate";

  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      const changed = await repo.setContributionStatus({ sessionId: s.id }, "succeeded", s.payment_intent ?? undefined);
      if (changed?.before === "pending") await repo.addRaised(changed.goalId, changed.amountCents);
      return "applied";
    }
    case "charge.refunded":
    case "charge.dispute.created": {
      const status = event.type === "charge.refunded" ? "refunded" : "disputed";
      const changed = await repo.setContributionStatus({ paymentIntentId: event.data.object.payment_intent }, status);
      if (changed?.before === "succeeded") await repo.addRaised(changed.goalId, -changed.amountCents);
      return "applied";
    }
    case "account.updated":
      await repo.setChargesEnabled(event.data.object.id, event.data.object.charges_enabled);
      return "applied";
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
    accountId = (await stripe.createExpressAccount(country)).id;
    await repo.saveStripeAccount(userId, accountId, country);
  }

  const url = await stripe.createAccountLink(accountId, `${origin}/dashboard/stripe/refresh`, `${origin}/dashboard/stripe/return`);
  return { ok: true, url };
}
