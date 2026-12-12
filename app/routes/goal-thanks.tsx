import { env } from "cloudflare:workers";
import { data } from "react-router";
import { ChipIcon } from "~/components/chip-icon";
import { PageShell } from "~/components/page-shell";
import { getDb } from "~/db/client";
import { d1PaymentsRepo } from "~/db/repo.server";
import { cleanHandle } from "~/lib/goal";
import type { Route } from "./+types/goal-thanks";

type ThanksProps = { handle: string; gpuName: string };

export function meta(): Route.MetaDescriptors {
  return [{ title: "Thank you · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

/** Says thanks only. Money is counted by the Stripe webhook, never by this page. */
export async function loader({ params }: Route.LoaderArgs): Promise<ThanksProps> {
  const page = await d1PaymentsRepo(getDb(env.DB)).findGoalPage(cleanHandle(params.handle));
  if (!page) throw data("Not found", { status: 404 });
  return { handle: page.handle, gpuName: page.gpuName };
}

export function ThanksView({ handle, gpuName }: ThanksProps): React.JSX.Element {
  return (
    <PageShell>
      <section className="center" aria-labelledby="thanks-h">
        <div className="block panel">
          <ChipIcon size={56} />
          <h1 id="thanks-h" className="page-h">Thank you for chipping in</h1>
          <p className="lead">You're helping {handle} buy a {gpuName}. Stripe is confirming your payment, and it will show on the page in a moment.</p>
          <a className="pill lg" href={`/${handle}`}>Back to {handle}'s page</a>
        </div>
      </section>
    </PageShell>
  );
}

export default function Thanks({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <ThanksView {...loaderData} />;
}
