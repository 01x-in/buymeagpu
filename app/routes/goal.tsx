import { env } from "cloudflare:workers";
import { data, redirect } from "react-router";
import { ChipIcon } from "~/components/chip-icon";
import { ChipInForm } from "~/components/chip-in-form";
import { PageShell } from "~/components/page-shell";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { cleanHandle, formatUsd, SITE_ORIGIN } from "~/lib/goal";
import { acceptsPayments, parseChipIn, startCheckout } from "~/server/payments";
import { isStripeConfigured, readStripeEnv, stripeGateway } from "~/server/stripe.server";
import type { Route } from "./+types/goal";

export type GoalPageProps = {
  handle: string;
  gpuName: string;
  targetCents: number;
  raisedCents: number;
  acceptingPayments: boolean;
  error: string | null;
};

const FIELD_ERRORS = {
  handle: "This page can't take payments right now.",
  amount: "Choose an amount from $1 to $10,000.",
  name: "Keep your name under 60 characters.",
  note: "Keep the note under 280 characters.",
} as const;

export function meta({ loaderData: d }: Route.MetaArgs): Route.MetaDescriptors {
  if (!d) return [{ title: "Page not found · Buy me a GPU" }];
  return [
    { title: `Help ${d.handle} buy a ${d.gpuName} · Buy me a GPU` },
    { name: "description", content: `${d.handle} is raising ${formatUsd(d.targetCents)} for a ${d.gpuName}. Anyone can chip in.` },
    { property: "og:title", content: `Help ${d.handle} buy a ${d.gpuName}` },
    { property: "og:url", content: `${SITE_ORIGIN}/${d.handle}` },
    { property: "og:image", content: `${SITE_ORIGIN}/og/${d.handle}.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/${d.handle}` },
  ];
}

export async function loader({ params }: Route.LoaderArgs): Promise<GoalPageProps> {
  const handle = cleanHandle(params.handle);
  if (handle !== params.handle) throw redirect(`/${handle}`);
  const page = await d1PaymentsRepo(getDb(env.DB)).findGoalPage(handle);
  if (!page) throw data("Not found", { status: 404 });
  return {
    handle: page.handle,
    gpuName: page.gpuName,
    targetCents: page.targetCents,
    raisedCents: page.raisedCents,
    acceptingPayments: acceptsPayments(page) && isStripeConfigured(env),
    error: null,
  };
}

export async function action({ request, params }: Route.ActionArgs): Promise<{ error: string }> {
  const parsed = parseChipIn({ ...Object.fromEntries(await request.formData()), handle: params.handle });
  if (!parsed.ok) return { error: FIELD_ERRORS[parsed.field] };
  const keys = readStripeEnv(env);
  if (!keys) return { error: FIELD_ERRORS.handle };
  const result = await startCheckout(d1PaymentsRepo(getDb(env.DB)), stripeGateway(keys.STRIPE_SECRET_KEY), parsed.value, new URL(request.url).origin, Date.now());
  if (!result.ok) return { error: FIELD_ERRORS.handle };
  throw redirect(result.url, 303);
}

export function GoalPageView(props: GoalPageProps): React.JSX.Element {
  const pct = props.targetCents > 0 ? Math.min(100, Math.round((props.raisedCents / props.targetCents) * 100)) : 0;
  return (
    <PageShell>
      <section aria-labelledby="goal-h">
        <div className="block tint split">
          <div>
            <p className="kick">buymeagpu.com/{props.handle}</p>
            <h1 id="goal-h" className="page-h">Help {props.handle} buy a {props.gpuName}</h1>
            <div className="goal">
              <ChipIcon size={56} />
              <div><b>{props.gpuName}</b><small>Goal: {formatUsd(props.targetCents)} at today's price</small></div>
            </div>
            <div className="bar" role="img" aria-label={`${pct}% funded`}><i style={{ width: `${pct}%` }} /></div>
            <p className="raised">
              <span><strong>{formatUsd(props.raisedCents)}</strong> of {formatUsd(props.targetCents)}</span>
              <span>{pct}% funded</span>
            </p>
          </div>
          {props.acceptingPayments ? (
            <ChipInForm handle={props.handle} targetCents={props.targetCents} error={props.error} />
          ) : (
            <div className="widget">
              <h3>Chip in for the card</h3>
              <p className="note">{props.handle} hasn't finished setting up payouts yet. Check back soon.</p>
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}

export default function Goal({ loaderData, actionData }: Route.ComponentProps): React.JSX.Element {
  return <GoalPageView {...loaderData} error={actionData?.error ?? null} />;
}
