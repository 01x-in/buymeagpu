import { beforeEach, describe, expect, it } from "vitest";
import {
  applyStripeEvent,
  connectStripe,
  type ContributionRow,
  type GoalPage,
  parseChipIn,
  type PaymentsRepo,
  startCheckout,
  type StripeGateway,
} from "./payments";

const ORIGIN = "https://buymeagpu.com";
const NOW = 1_797_000_000_000;

type Memory = PaymentsRepo & {
  page: GoalPage;
  contributions: ContributionRow[];
  events: Set<string>;
  accounts: Map<string, boolean>;
  profileAccount: { userId: string; accountId: string | null; country: string | null };
};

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
    },
    contributions: [],
    events: new Set(),
    accounts: new Map(),
    profileAccount: { userId: "user_1", accountId: null, country: null },
    async findGoalPage(handle) { return handle === m.page.handle ? m.page : null; },
    async insertContribution(row) { m.contributions.push(row); },
    async setContributionStatus(where, status, paymentIntentId) {
      const c = m.contributions.find((x) => ("sessionId" in where ? x.stripeCheckoutSessionId === where.sessionId : x.stripePaymentIntentId === where.paymentIntentId));
      if (!c) return null;
      const before = c.status;
      c.status = status;
      if (paymentIntentId) c.stripePaymentIntentId = paymentIntentId;
      return { goalId: c.goalId, amountCents: c.amountCents, before };
    },
    async addRaised(goalId, deltaCents) { if (goalId === m.page.goalId) m.page = { ...m.page, raisedCents: m.page.raisedCents + deltaCents }; },
    async recordEvent(id) { if (m.events.has(id)) return false; m.events.add(id); return true; },
    async setChargesEnabled(accountId, enabled) { m.accounts.set(accountId, enabled); },
    async findStripeAccount(userId) { return userId === m.profileAccount.userId ? m.profileAccount : null; },
    async saveStripeAccount(userId, accountId, country) { m.profileAccount = { userId, accountId, country }; },
  };
  return m;
}

function fakeStripe(): StripeGateway & { sessions: unknown[]; created: string[] } {
  const f = {
    sessions: [] as unknown[],
    created: [] as string[],
    async createCheckoutSession(params: Parameters<StripeGateway["createCheckoutSession"]>[0]) {
      f.sessions.push(params);
      return { id: `cs_${f.sessions.length}`, url: `https://checkout.stripe.com/c/pay/cs_${f.sessions.length}` };
    },
    async createExpressAccount(country: string) { f.created.push(country); return { id: "acct_new" }; },
    async createAccountLink(accountId: string, refreshUrl: string, returnUrl: string) {
      return `https://connect.stripe.com/setup/e/${accountId}?r=${encodeURIComponent(refreshUrl)}&ok=${encodeURIComponent(returnUrl)}`;
    },
    async listSupportedCountries() { return ["US", "GB", "DE"]; },
  };
  return f;
}

let repo: Memory;
let stripe: ReturnType<typeof fakeStripe>;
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
    expect(parseChipIn({ handle: "tina", amount: "2.50" })).toEqual({ ok: false, field: "amount" });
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
    repo.page = { ...repo.page, chargesEnabled: true, stripeAccountId: null };
    expect(await startCheckout(repo, stripe, input, ORIGIN, NOW)).toEqual({ ok: false, reason: "not-accepting" });
    expect(stripe.sessions).toHaveLength(0);
  });
});

describe("applyStripeEvent", () => {
  async function paidFor(amountCents: number): Promise<void> {
    await startCheckout(repo, stripe, { handle: "tina", amountCents, supporterName: null, note: null }, ORIGIN, NOW);
  }

  const completed = (id: string, sessionId: string, paymentStatus = "paid") => ({
    id,
    type: "checkout.session.completed",
    data: { object: { id: sessionId, payment_intent: "pi_1", payment_status: paymentStatus } },
  });

  it("marks a paid session succeeded and adds it to the goal", async () => {
    await paidFor(2_500);
    expect(await applyStripeEvent(repo, completed("evt_1", "cs_1"))).toBe("applied");
    expect(repo.contributions[0]).toMatchObject({ status: "succeeded", stripePaymentIntentId: "pi_1" });
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("handles each event once", async () => {
    await paidFor(2_500);
    await applyStripeEvent(repo, completed("evt_1", "cs_1"));
    expect(await applyStripeEvent(repo, completed("evt_1", "cs_1"))).toBe("duplicate");
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("does not count a session twice even under a new event id", async () => {
    await paidFor(2_500);
    await applyStripeEvent(repo, completed("evt_1", "cs_1"));
    await applyStripeEvent(repo, completed("evt_2", "cs_1"));
    expect(repo.page.raisedCents).toBe(2_500);
  });

  it("ignores a session that is not paid yet", async () => {
    await paidFor(2_500);
    expect(await applyStripeEvent(repo, completed("evt_1", "cs_1", "unpaid"))).toBe("ignored");
    expect(repo.page.raisedCents).toBe(0);
  });

  it("takes a full refund back off the goal", async () => {
    await paidFor(2_500);
    await applyStripeEvent(repo, completed("evt_1", "cs_1"));
    const refund = { id: "evt_2", type: "charge.refunded", data: { object: { payment_intent: "pi_1", refunded: true } } };
    expect(await applyStripeEvent(repo, refund)).toBe("applied");
    expect(repo.contributions[0]?.status).toBe("refunded");
    expect(repo.page.raisedCents).toBe(0);
  });

  it("takes a disputed payment off the goal", async () => {
    await paidFor(2_500);
    await applyStripeEvent(repo, completed("evt_1", "cs_1"));
    const dispute = { id: "evt_3", type: "charge.dispute.created", data: { object: { payment_intent: "pi_1" } } };
    expect(await applyStripeEvent(repo, dispute)).toBe("applied");
    expect(repo.contributions[0]?.status).toBe("disputed");
    expect(repo.page.raisedCents).toBe(0);
  });

  it("stores whether a connected account can take payments", async () => {
    const updated = { id: "evt_4", type: "account.updated", data: { object: { id: "acct_1", charges_enabled: true } } };
    expect(await applyStripeEvent(repo, updated)).toBe("applied");
    expect(repo.accounts.get("acct_1")).toBe(true);
  });

  it("ignores event types it doesn't handle, and malformed ones", async () => {
    expect(await applyStripeEvent(repo, { id: "evt_5", type: "customer.created", data: { object: {} } })).toBe("ignored");
    expect(await applyStripeEvent(repo, { nonsense: true })).toBe("ignored");
  });
});

describe("connectStripe", () => {
  it("creates an Express account in a supported country and returns the onboarding link", async () => {
    const result = await connectStripe(repo, stripe, "user_1", "gb", ORIGIN);
    expect(stripe.created).toEqual(["GB"]);
    expect(repo.profileAccount).toEqual({ userId: "user_1", accountId: "acct_new", country: "GB" });
    expect(result).toEqual({
      ok: true,
      url: "https://connect.stripe.com/setup/e/acct_new?r=https%3A%2F%2Fbuymeagpu.com%2Fdashboard%2Fstripe%2Frefresh&ok=https%3A%2F%2Fbuymeagpu.com%2Fdashboard%2Fstripe%2Freturn",
    });
  });

  it("reuses the account it already made", async () => {
    repo.profileAccount = { userId: "user_1", accountId: "acct_old", country: "US" };
    const result = await connectStripe(repo, stripe, "user_1", "US", ORIGIN);
    expect(stripe.created).toEqual([]);
    expect(result).toMatchObject({ ok: true });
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
