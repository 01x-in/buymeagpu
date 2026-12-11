import { env } from "cloudflare:workers";
import { data, redirect } from "react-router";
import { kitLinks, KIT_ROUTE } from "~/components/profile/kit";
import { ProfilePage, type ProfilePageProps } from "~/components/profile/profile-page";
import { fullName, shortCardName } from "~/components/profile/shared";
import { getDb } from "~/db/client";
import { d1PaymentsRepo, findHandleRedirect, getProfileView } from "~/db/repo.server";
import { cleanHandle, formatUsd, SITE_ORIGIN } from "~/lib/goal";
import { acceptsPayments, parseChipIn, startCheckout } from "~/server/payments";
import { buildProfileView } from "~/server/profile-view";
import { isStripeConfigured, readStripeEnv, stripeGateway } from "~/server/stripe.server";
import type { Route } from "./+types/goal";

/** The page's data: everything ProfilePage needs but the chip-in error, which the action returns. */
export type GoalPageData = Omit<ProfilePageProps, "chipInError">;

const FIELD_ERRORS = {
  handle: "This page can't take payments right now.",
  amount: "Choose an amount from $1 to $10,000.",
  name: "Keep your name under 60 characters.",
  note: "Keep the note under 280 characters.",
} as const;

export const handle = KIT_ROUTE;

export const links: Route.LinksFunction = () => kitLinks();

export function meta({ loaderData }: Route.MetaArgs): Route.MetaDescriptors {
  return loaderData ? goalMeta(loaderData) : [{ title: "Page not found · Buy me a GPU" }];
}

/** The page's title, description and share tags. */
export function goalMeta(d: GoalPageData): Route.MetaDescriptors {
  const name = fullName(d.person);
  const card = shortCardName(d.goal.gpuName);
  const role = d.doc?.role ? `${d.doc.role.toLowerCase()}, ` : "";
  return [
    { title: `${name}: GPU fund for a ${card} · Buy me a GPU` },
    { name: "description", content: `${name}, ${role}is raising ${formatUsd(d.goal.targetCents)} for a ${d.goal.gpuName}. Anyone can chip in.` },
    { property: "og:type", content: "profile" },
    { property: "og:title", content: `Help ${name} buy a ${card}` },
    { property: "og:url", content: `${SITE_ORIGIN}/${d.person.handle}` },
    { property: "og:image", content: `${SITE_ORIGIN}/og/${d.person.handle}.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/${d.person.handle}` },
  ];
}

export async function loader({ params }: Route.LoaderArgs): Promise<GoalPageData> {
  const handle = cleanHandle(params.handle);
  if (handle !== params.handle) throw redirect(`/${handle}`);
  const db = getDb(env.DB);
  const raw = await getProfileView(db, handle);
  if (!raw) {
    // A page link that changed in the last 90 days still leads to its owner, with a temporary redirect.
    const moved = await findHandleRedirect(db, handle, Date.now());
    // Temporary and uncached: the old link stops redirecting after 90 days and may then belong to someone else.
    if (moved) throw redirect(`/${moved}`, { status: 302, headers: { "Cache-Control": "no-store" } });
    throw data("Not found", { status: 404 });
  }
  return {
    ...buildProfileView(raw),
    acceptingPayments: acceptsPayments(raw) && isStripeConfigured(env),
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

export default function Goal({ loaderData, actionData }: Route.ComponentProps): React.JSX.Element {
  return <ProfilePage {...loaderData} chipInError={actionData?.error ?? null} />;
}
