import { beforeEach, describe, expect, it } from "vitest";
import {
  applyStripeEvent,
  connectStripe,
  type ContributionRow,
  type ContributionStatus,
  type GoalPage,
  parseChipIn,
  type PaymentsRepo,
  startCheckout,
  type StripeGateway,
} from "./payments";

const ORIGIN = "https://buymeagpu.com";
const NOW = 1_797_000_000_000;

type Account = { accountId: string | null; country: string | null; charges: boolean; payouts: boolean; statusAt: number };

type Memory = PaymentsRepo & {
  page: GoalPage;
  contributions: ContributionRow[];
  events: Set<string>;
  account: Account;
  failNextTransition: boolean;
};

/** In-memory stand-in with the same rules as D1: transitions are conditional and all-or-nothing. */
function memoryRepo(): Memory {
  const m: Memory = {
    page: {
      userId: "user_1",
      handle: "tina",
      goalId: "goal_1",
      gpuName: "GeForce RTX 5090",
      targetCents: 199_900,
      raisedCents: 0,
      stripeAccountId: "acct_1",
      chargesEnabled: true,
      payoutsEnabled: true,
    },
    contributions: [],
    events: new Set(),
    account: { accountId: null, country: null, charges: false, payouts: false, statusAt: 0 },
    failNextTransition: false,
    async findGoalPage(handle) { return handle === m.page.handle ? m.page : null; },
    async insertContribution(row) { m.contributions.push(row); },
    async transitionContribution(where, from, to, opts) {
      if (m.failNextTransition) { m.failNextTransition = false; throw new Error("D1 unavailable"); }
      const c = m.contributions.find((x) => ("sessionId" in where ? x.stripeCheckoutSessionId === where.sessionId : x.stripePaymentIntentId === where.paymentIntentId));
      if (!c || !from.includes(c.status)) return null;
      c.status = to;
      if (opts.paymentIntentId) c.stripePaymentIntentId = opts.paymentIntentId;
      if (opts.raisedSign !== 0 && c.goalId === m.page.goalId) {
        m.page = { ...m.page, raisedCents: Math.max(0, m.page.raisedCents + opts.raisedSign * c.amountCents) };
      }
      return { goalId: c.goalId, amountCents: c.amountCents };
    },
    async attachPaymentIntent(sessionId, paymentIntentId) {
      const c = m.contributions.find((x) => x.stripeCheckoutSessionId === sessionId);
      if (c && !c.stripePaymentIntentId) c.stripePaymentIntentId = paymentIntentId;
    },
    async hasEvent(id) { return m.events.has(id); },
    async recordEvent(id) { m.events.add(id); },
    async setAccountStatus(accountId, status, at) {
      if (m.page.stripeAccountId !== accountId || at < m.account.statusAt) return;
      m.account = { ...m.account, charges: status.chargesEnabled, payouts: status.payoutsEnabled, statusAt: at };
      m.page = { ...m.page, chargesEnabled: status.chargesEnabled };
    },
    async findStripeAccount(userId) {
      return userId === "user_1" ? { userId, accountId: m.account.accountId, country: m.account.country } : null;
    },
    async saveStripeAccountIfNone(_userId, accountId, country) {
      if (!m.account.accountId) m.account = { ...m.account, accountId, country };
      return m.account.accountId ?? accountId;
    },
  };
  return m;
}

type FakeStripe = StripeGateway & {
  sessions: unknown[];
  created: Array<{ country: string; key: string }>;
  sessionForPi: Record<string, string>;
  accountStatus: { chargesEnabled: boolean; payoutsEnabled: boolean };
  /** Runs while a session is being looked up, to simulate another event landing at that moment. */
  duringLookup: (() => Promise<void>) | null;
};

function fakeStripe(): FakeStripe {
  const f: FakeStripe = {
    sessions: [] as unknown[],
    created: [] as Array<{ country: string; key: string }>,
    sessionForPi: {} as Record<string, string>,
    accountStatus: { chargesEnabled: true, payoutsEnabled: true },
    duringLookup: null,
    async createCheckoutSession(params: Parameters<StripeGateway["createCheckoutSession"]>[0]) {
      f.sessions.push(params);
      return { id: `cs_${f.sessions.length}`, url: `https://checkout.stripe.com/c/pay/cs_${f.sessions.length}` };
    },
    async createExpressAccount(country: string, idempotencyKey: string) {
      f.created.push({ country, key: idempotencyKey });
      return { id: "acct_new" };
    },
    async createAccountLink(accountId: string, refreshUrl: string, returnUrl: string) {
      return `https://connect.stripe.com/setup/e/${accountId}?r=${encodeURIComponent(refreshUrl)}&ok=${encodeURIComponent(returnUrl)}`;
    },
    async listSupportedCountries() { return ["US", "GB", "DE"]; },
    async findCheckoutSessionId(_accountId: string, paymentIntentId: string) {
      if (f.duringLookup) await f.duringLookup();
      return f.sessionForPi[paymentIntentId] ?? null;
    },
    async retrieveAccountStatus() { return f.accountStatus; },
  };
  return f;
}

let repo: Memory;
let stripe: FakeStripe;
beforeEach(() => {
  repo = memoryRepo();
  stripe = fakeStripe();
});

describe("parseChipIn", () => {
  it("turns whole dollars into cents and trims the name and note", () => {
    expect(parseChipIn({ handle: "tina", amount: "25", name: "  Sam ", note: " Go! " })).toEqual({
      ok: true,
      value: { handle: "tina", amountCents: 2_500, supporterName: "Sam", note: "Go!" },
    });
  });

  it("treats an empty name and note as none", () => {
    expect(parseChipIn({ handle: "tina", amount: "5", name: "", note: "" })).toMatchObject({ ok: true, value: { supporterName: null, note: null } });
  });

  it("refuses amounts under $1, over $10,000 or not whole dollars", () => {
    expect(parseChipIn({ handle: "tina", amount: "0" })).toEqual({ ok: false, field: "amount" });
    expect(parseChipIn({ handle: "tina", amount: "10001" })).toEqual({ ok: false, field: "amount" });
    expect(parseChipIn({ handle: "tina", amount: "12.50" })).toEqual({ ok: false, field: "amount" });
    expect(parseChipIn({ handle: "tina", amount: "lots" })).toEqual({ ok: false, field: "amount" });
  });

  it("refuses a note over 280 characters and a name over 60", () => {
    expect(parseChipIn({ handle: "tina", amount: "5", note: "x".repeat(281) })).toEqual({ ok: false, field: "note" });
    expect(parseChipIn({ handle: "tina", amount: "5", name: "x".repeat(61) })).toEqual({ ok: false, field: "name" });
  });
});

describe("startCheckout", () => {
  const input = { handle: "tina", amountCents: 2_500, supporterName: "Sam", note: "Good luck" };

  it("creates a session on the creator's own account and a pending contribution", async () => {
    const result = await startCheckout(repo, stripe, input, ORIGIN, NOW);
    expect(result).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_1" });
    expect(stripe.sessions[0]).toEqual({
      accountId: "acct_1",
      amountCents: 2_500,
      productName: "Toward a GeForce RTX 5090 for tina",
      successUrl: "https://buymeagpu.com/tina/thanks?session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "https://buymeagpu.com/tina",
      metadata: { goal_id: "goal_1", handle: "tina" },
    });
    expect(repo.contributions).toEqual([
      expect.objectContaining({ goalId: "goal_1", amountCents: 2_500, supporterName: "Sam", note: "Good luck", stripeCheckoutSessionId: "cs_1", status: "pending" }),
    ]);
  });

  it("refuses a handle with no goal", async () => {
    expect(await startCheckout(repo, stripe, { ...input, handle: "nobody" }, ORIGIN, NOW)).toEqual({ ok: false, reason: "no-goal" });
  });

  it("refuses when the creator can't take payments yet", async () => {
    repo.page = { ...repo.page, chargesEnabled: false };
    expect(await startCheckout(repo, stripe, input, ORIGIN, NOW)).toEqual({ ok: false, reason: "not-accepting" });
    repo.page = { ...repo.page, chargesEnabled: true, payoutsEnabled: false };
    expect(await startCheckout(repo, stripe, input, ORIGIN, NOW)).toEqual({ ok: false, reason: "not-accepting" });
    repo.page = { ...repo.page, payoutsEnabled: true, stripeAccountId: null };
    expect(await startCheckout(repo, stripe, input, ORIGIN, NOW)).toEqual({ ok: false, reason: "not-accepting" });
    expect(stripe.sessions).toHaveLength(0);
  });
});

describe("applyStripeEvent", () => {
  async function checkout(amountCents: number): Promise<void> {
    await startCheckout(repo, stripe, { handle: "tina", amountCents, supporterName: null, note: null }, ORIGIN, NOW);
  }

  const session = (type: string, id: string, sessionId: string, paymentStatus = "paid") => ({
    id,
    type,
    account: "acct_1",
    created: 100,
    data: { object: { id: sessionId, payment_intent: "pi_1", payment_status: paymentStatus } },
  });
  const completed = (id: string, sessionId: string, paymentStatus = "paid") => session("checkout.session.completed", id, sessionId, paymentStatus);
  const refunded = (id: string) => ({ id, type: "charge.refunded", account: "acct_1", created: 200, data: { object: { payment_intent: "pi_1", refunded: true } } });
  const disputed = (id: string) => ({ id, type: "charge.dispute.created", account: "acct_1", created: 200, data: { object: { payment_intent: "pi_1" } } });
  const status = (s: ContributionStatus) => repo.contributions[0]?.status === s;

  it("marks a paid session succeeded and adds it to the goal", async () => {
    await checkout(2_500);
    expect(await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"))).toBe("applied");
    expect(repo.contributions[0]).toMatchObject({ status: "succeeded", stripePaymentIntentId: "pi_1" });
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("handles each event once", async () => {
    await checkout(2_500);
    await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"));
    expect(await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"))).toBe("duplicate");
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("never counts a payment twice, even under two event ids at once", async () => {
    await checkout(2_500);
    await Promise.all([applyStripeEvent(repo, stripe, completed("evt_1", "cs_1")), applyStripeEvent(repo, stripe, completed("evt_2", "cs_1"))]);
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("does not record the event when applying it fails, so Stripe's retry still counts", async () => {
    await checkout(2_500);
    repo.failNextTransition = true;
    await expect(applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"))).rejects.toThrow();
    expect(repo.events.has("evt_1")).toBe(false);
    expect(await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"))).toBe("applied");
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("keeps an unpaid session pending and counts it when the delayed payment succeeds", async () => {
    await checkout(2_500);
    expect(await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1", "unpaid"))).toBe("applied");
    expect(status("pending")).toBe(true);
    expect(repo.contributions[0]?.stripePaymentIntentId).toBe("pi_1");
    expect(await applyStripeEvent(repo, stripe, session("checkout.session.async_payment_succeeded", "evt_2", "cs_1"))).toBe("applied");
    expect(status("succeeded")).toBe(true);
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("marks a delayed payment that fails, without counting it", async () => {
    await checkout(2_500);
    await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1", "unpaid"));
    expect(await applyStripeEvent(repo, stripe, session("checkout.session.async_payment_failed", "evt_2", "cs_1"))).toBe("applied");
    expect(status("failed")).toBe(true);
    expect(repo.page.raisedCents).toBe(0);
  });

  it("takes a full refund back off the goal", async () => {
    await checkout(2_500);
    await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"));
    expect(await applyStripeEvent(repo, stripe, refunded("evt_2"))).toBe("applied");
    expect(status("refunded")).toBe(true);
    expect(repo.page.raisedCents).toBe(0);
  });

  it("takes a disputed payment off the goal", async () => {
    await checkout(2_500);
    await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"));
    expect(await applyStripeEvent(repo, stripe, disputed("evt_3"))).toBe("applied");
    expect(status("disputed")).toBe(true);
    expect(repo.page.raisedCents).toBe(0);
  });

  it("keeps a refund that arrives before the payment was confirmed", async () => {
    await checkout(2_500);
    stripe.sessionForPi = { pi_1: "cs_1" };
    expect(await applyStripeEvent(repo, stripe, refunded("evt_2"))).toBe("applied");
    expect(status("refunded")).toBe(true);
    expect(await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"))).toBe("applied");
    expect(status("refunded")).toBe(true);
    expect(repo.page.raisedCents).toBe(0);
  });

  it("keeps a refund when the payment is confirmed in the middle of matching it", async () => {
    await checkout(2_500);
    stripe.sessionForPi = { pi_1: "cs_1" };
    stripe.duringLookup = async () => {
      stripe.duringLookup = null;
      await applyStripeEvent(repo, stripe, completed("evt_1", "cs_1"));
    };
    expect(await applyStripeEvent(repo, stripe, refunded("evt_2"))).toBe("applied");
    expect(status("refunded")).toBe(true);
    expect(repo.page.raisedCents).toBe(0);
  });

  it("stores whether a connected account can take payments and pay out", async () => {
    stripe.accountStatus = { chargesEnabled: true, payoutsEnabled: false };
    const updated = { id: "evt_4", type: "account.updated", account: "acct_1", created: 300, data: { object: { id: "acct_1", charges_enabled: true, payouts_enabled: false } } };
    expect(await applyStripeEvent(repo, stripe, updated)).toBe("applied");
    expect(repo.account).toMatchObject({ charges: true, payouts: false, statusAt: 300 });
  });

  it("stores the account's current status from Stripe, not the event's snapshot", async () => {
    stripe.accountStatus = { chargesEnabled: false, payoutsEnabled: false };
    const stale = { id: "evt_8", type: "account.updated", account: "acct_1", created: 300, data: { object: { id: "acct_1", charges_enabled: true, payouts_enabled: true } } };
    await applyStripeEvent(repo, stripe, stale);
    expect(repo.account).toMatchObject({ charges: false, payouts: false });
  });

  it("ignores an account update older than the one already stored", async () => {
    const newer = { id: "evt_5", type: "account.updated", account: "acct_1", created: 500, data: { object: { id: "acct_1", charges_enabled: false, payouts_enabled: false } } };
    const older = { id: "evt_6", type: "account.updated", account: "acct_1", created: 400, data: { object: { id: "acct_1", charges_enabled: true, payouts_enabled: true } } };
    stripe.accountStatus = { chargesEnabled: false, payoutsEnabled: false };
    await applyStripeEvent(repo, stripe, newer);
    stripe.accountStatus = { chargesEnabled: true, payoutsEnabled: true };
    await applyStripeEvent(repo, stripe, older);
    expect(repo.account).toMatchObject({ charges: false, payouts: false, statusAt: 500 });
  });

  it("ignores event types it doesn't handle, and malformed ones", async () => {
    expect(await applyStripeEvent(repo, stripe, { id: "evt_7", type: "customer.created", created: 1, data: { object: {} } })).toBe("ignored");
    expect(await applyStripeEvent(repo, stripe, { nonsense: true })).toBe("ignored");
  });
});

describe("connectStripe", () => {
  it("creates an Express account in a supported country, once per person, and returns the onboarding link", async () => {
    const result = await connectStripe(repo, stripe, "user_1", "gb", ORIGIN);
    expect(stripe.created).toEqual([{ country: "GB", key: "express-account-user_1-GB" }]);
    expect(repo.account).toMatchObject({ accountId: "acct_new", country: "GB" });
    expect(result).toEqual({
      ok: true,
      url: "https://connect.stripe.com/setup/e/acct_new?r=https%3A%2F%2Fbuymeagpu.com%2Fdashboard%2Fstripe%2Frefresh&ok=https%3A%2F%2Fbuymeagpu.com%2Fdashboard%2Fstripe%2Freturn",
    });
  });

  it("links to the account that was saved first when two requests race", async () => {
    repo.saveStripeAccountIfNone = async () => "acct_first";
    const result = await connectStripe(repo, stripe, "user_1", "US", ORIGIN);
    expect(result.ok && result.url).toContain("acct_first");
  });

  it("reuses the account it already made", async () => {
    repo.account = { ...repo.account, accountId: "acct_old", country: "US" };
    const result = await connectStripe(repo, stripe, "user_1", "US", ORIGIN);
    expect(stripe.created).toEqual([]);
    expect(result.ok && result.url).toContain("acct_old");
  });

  it("refuses a country Stripe doesn't support", async () => {
    expect(await connectStripe(repo, stripe, "user_1", "IN", ORIGIN)).toEqual({ ok: false, reason: "unsupported-country" });
    expect(stripe.created).toEqual([]);
  });

  it("refuses someone without a page yet", async () => {
    expect(await connectStripe(repo, stripe, "user_x", "US", ORIGIN)).toEqual({ ok: false, reason: "no-profile" });
  });
});
