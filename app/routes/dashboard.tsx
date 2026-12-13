import { env } from "cloudflare:workers";
import { Form, redirect } from "react-router";
import { z } from "zod";
import { BadgeSnippet } from "~/components/badge-snippet";
import { ChipIcon } from "~/components/chip-icon";
import { PageShell } from "~/components/page-shell";
import { getDb } from "~/db/client";
import { d1AccountsRepo, d1ProfilePagesRepo, getDashboardData, listActiveGpus, priceHistory } from "~/db/repo.server";
import { formatUsd } from "~/lib/goal";
import { chooseGoal, ensureUser } from "~/server/accounts";
import { priceSummary } from "~/server/prices";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/dashboard";

const DAY_MS = 86_400_000;

export type PickGpu = { id: string; name: string; vramGb: number; currentPriceCents: number };
export type CurrentGoal = { gpuId: string; gpuName: string; targetCents: number; raisedCents: number };

export type DashboardProps =
  | { signedIn: false }
  | {
      signedIn: true;
      handle: string;
      goal: CurrentGoal | null;
      gpus: PickGpu[];
      preselect: string | null;
      payouts: "none" | "pending" | "on";
      payoutsError: PayoutsError | null;
      /** When the goal card's price was last checked, and its lowest price in the last 30 days. */
      prices?: PriceNote | null;
      /** The profile page: published at least once, and whether the draft has changes not published yet. */
      page?: { published: boolean; unpublished: boolean };
      /** Set when the last goal choice failed, from ?goal= after the action redirects. */
      goalError?: "unknown-gpu" | null;
    };

export type PriceNote = { checkedAt: number; lowest30dCents: number | null };

export type PayoutsError = "unsupported-country" | "no-profile";

export function meta(): Route.MetaDescriptors {
  return [{ title: "Your GPU goal · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs): Promise<DashboardProps> {
  const person = await getSignedInPerson(request);
  if (!person) return { signedIn: false };
  const db = getDb(env.DB);
  await ensureUser(d1AccountsRepo(db), person, Date.now());
  const data = await getDashboardData(db, person.id);
  if (!data.handle) throw redirect("/start");
  const catalog = await listActiveGpus(db);
  const gpus = catalog.map(({ id, name, vramGb, currentPriceCents }) => ({ id, name, vramGb, currentPriceCents }));
  const params = new URL(request.url).searchParams;
  const preselect = params.get("gpu");
  const err = params.get("payouts");
  // The goal's card comes from getDashboardData, not the catalog, so its price notes stay after it leaves the catalog.
  const goal = data.goal;
  const history = goal ? priceSummary(await priceHistory(db, goal.gpuId, Date.now() - 30 * DAY_MS)) : null;
  const pageRow = await d1ProfilePagesRepo(db).find(person.id);
  return {
    signedIn: true,
    handle: data.handle,
    page: { published: pageRow?.publishedJson != null, unpublished: pageRow !== null && pageRow.draftJson !== pageRow.publishedJson },
    goal: goal ? { gpuId: goal.gpuId, gpuName: goal.gpuName, targetCents: goal.targetCents, raisedCents: goal.raisedCents } : null,
    gpus,
    preselect: gpus.some((g) => g.id === preselect) ? preselect : null,
    payouts: !data.stripeAccountId ? "none" : data.chargesEnabled && data.payoutsEnabled ? "on" : "pending",
    payoutsError: err === "unsupported-country" || err === "no-profile" ? err : null,
    prices: goal ? { checkedAt: goal.priceCheckedAt, lowest30dCents: history?.lowestCents ?? null } : null,
    goalError: params.get("goal") === "unknown-gpu" ? "unknown-gpu" : null,
  };
}

const goalForm = z.object({ gpuId: z.string().min(1).max(64) });

export async function action({ request }: Route.ActionArgs): Promise<Response> {
  const person = await getSignedInPerson(request);
  if (!person) throw redirect("/dashboard");
  const parsed = goalForm.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return redirect("/dashboard?goal=unknown-gpu");
  const result = await chooseGoal(d1AccountsRepo(getDb(env.DB)), person.id, parsed.data.gpuId, Date.now());
  if (!result.ok) return redirect(result.reason === "no-handle" ? "/start" : "/dashboard?goal=unknown-gpu");
  return redirect("/dashboard");
}

function checkedOn(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function GoalSummary({ goal, prices }: { goal: CurrentGoal; prices: PriceNote | null }): React.JSX.Element {
  const pct = goal.targetCents > 0 ? Math.min(100, Math.round((goal.raisedCents / goal.targetCents) * 100)) : 0;
  return (
    <div className="widget" style={{ textAlign: "left", margin: "0 auto", maxWidth: 620 }}>
      <div className="goal">
        <ChipIcon size={56} />
        <div><b>{goal.gpuName}</b><small>Your current goal</small></div>
      </div>
      <div className="bar" role="img" aria-label={`${pct}% funded`}><i style={{ width: `${pct}%` }} /></div>
      <p className="raised">
        <span><strong>{formatUsd(goal.raisedCents)}</strong> of {formatUsd(goal.targetCents)}</span>
        <span>{pct}% funded</span>
      </p>
      {prices && (
        <p className="note" style={{ textAlign: "left" }}>
          {`Price checked ${checkedOn(prices.checkedAt)}`}
          {prices.lowest30dCents !== null && ` · Lowest in the last 30 days: ${formatUsd(prices.lowest30dCents)}`}
        </p>
      )}
    </div>
  );
}

function PageStatus({ page }: { page: { published: boolean; unpublished: boolean } }): React.JSX.Element {
  const note = !page.published
    ? "Your page shows only your card until you publish it."
    : page.unpublished
      ? "Unpublished changes: publish them from the editor."
      : "Your page is published.";
  return (
    <p className="notice page-status">
      <span>{note}</span> <a className="pill" href="/dashboard/page">Edit your page</a>
    </p>
  );
}

function Payouts({ status, error }: { status: "none" | "pending" | "on"; error: PayoutsError | null }): React.JSX.Element {
  if (status === "on") return <p className="notice">Payouts are on. Contributions go straight to your Stripe account.</p>;
  return (
    <Form method="post" action="/dashboard/stripe/connect" className="notice payouts">
      <p><b>{status === "pending" ? "Finish setting up Stripe" : "Connect Stripe to take payments"}</b></p>
      <p>Supporters pay through Stripe, and the money goes to your own account.</p>
      {status === "none" && (
        <div className="field">
          <label htmlFor="country">Your country</label>
          <input id="country" name="country" autoComplete="country" maxLength={2} placeholder="US" required />
        </div>
      )}
      {status === "pending" && <input type="hidden" name="country" value="XX" />}
      <button className="pill" type="submit">{status === "pending" ? "Continue on Stripe" : "Connect Stripe"}</button>
      {error === "unsupported-country" && <p className="err">Buy me a GPU isn't available in your country yet. Use a two-letter code, like US or GB.</p>}
    </Form>
  );
}

export function DashboardPage(props: DashboardProps): React.JSX.Element {
  return (
    <PageShell>
      {(openAuth) =>
        !props.signedIn ? (
          <section className="center" aria-labelledby="dash-h">
            <div className="block panel">
              <ChipIcon size={56} />
              <h1 id="dash-h" className="page-h">Log in to see your GPU goal</h1>
              <p className="lead">Your dashboard is where you pick your card and share your page.</p>
              <button className="pill lg" type="button" onClick={() => openAuth("")}>Log in or sign up</button>
            </div>
          </section>
        ) : (
          <section className="center" aria-labelledby="dash-h">
            <div className="block">
              <p className="kick">Your page: buymeagpu.com/{props.handle}</p>
              <h1 id="dash-h" className="page-h">Your GPU goal</h1>
              {props.page && <PageStatus page={props.page} />}
              {props.goalError === "unknown-gpu" && <p className="err" role="status">That card isn't in the catalog any more. Pick another.</p>}
              {props.goal ? <GoalSummary goal={props.goal} prices={props.prices ?? null} /> : <p className="notice">Pick the card you need. You can change it later.</p>}
              <Payouts status={props.payouts} error={props.payoutsError} />
              <Form method="post" className="gpu-pick" aria-label="Choose your goal card">
                {props.gpus.map((gpu) => {
                  const chosen = (props.preselect ?? props.goal?.gpuId) === gpu.id;
                  return (
                    <button key={gpu.id} type="submit" name="gpuId" value={gpu.id} aria-pressed={chosen}>
                      {gpu.name} · {gpu.vramGb} GB
                      <span>{formatUsd(gpu.currentPriceCents)}</span>
                    </button>
                  );
                })}
              </Form>
              <div className="embed badge-box">
                <div>
                  <h2 className="card-h">Add the badge to your README</h2>
                  <p className="lead">It shows your card and how much is funded, and links to your page.</p>
                  <img src={`/badge/${props.handle}.svg`} alt={`Buy me a GPU badge for ${props.handle}`} height={20} />
                </div>
                <BadgeSnippet handle={props.handle} />
              </div>
            </div>
          </section>
        )
      }
    </PageShell>
  );
}

export default function Dashboard({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <DashboardPage {...loaderData} />;
}
