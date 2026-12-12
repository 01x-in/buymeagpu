import { env } from "cloudflare:workers";
import { redirect } from "react-router";
import { z } from "zod";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { connectStripe } from "~/server/payments";
import { getSignedInPerson } from "~/server/session.server";
import { readStripeEnv, stripeGateway } from "~/server/stripe.server";
import type { Route } from "./+types/dashboard.stripe";

const connectForm = z.object({ country: z.string().trim().length(2) });

async function onboardingLink(request: Request, country: string): Promise<Response> {
  const person = await getSignedInPerson(request);
  if (!person) return redirect("/dashboard");
  const keys = readStripeEnv(env);
  if (!keys) return redirect("/dashboard?payouts=not-configured");
  const result = await connectStripe(d1PaymentsRepo(getDb(env.DB)), stripeGateway(keys.STRIPE_SECRET_KEY), person.id, country, new URL(request.url).origin);
  if (!result.ok) return redirect(`/dashboard?payouts=${result.reason}`);
  return redirect(result.url, 303);
}

/** POST /dashboard/stripe/connect: create the Express account (once) and go to Stripe's onboarding. */
export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (params.step !== "connect") return redirect("/dashboard");
  const parsed = connectForm.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return redirect("/dashboard?payouts=unsupported-country");
  return onboardingLink(request, parsed.data.country);
}

/** GET /dashboard/stripe/refresh: Stripe's link expired, make a new one. /return: back from Stripe. */
export async function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  if (params.step === "refresh") return onboardingLink(request, "");
  return redirect("/dashboard");
}
