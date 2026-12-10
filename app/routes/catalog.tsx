import { env } from "cloudflare:workers";
import { ChipIcon } from "~/components/chip-icon";
import { PageShell } from "~/components/page-shell";
import { getDb } from "~/db/client";
import { listActiveGpus } from "~/db/repo.server";
import type { Gpu } from "~/db/schema";
import { formatUsd, SITE_ORIGIN } from "~/lib/goal";
import type { Route } from "./+types/catalog";

export function meta(): Route.MetaDescriptors {
  return [
    { title: "The GPU catalog · Buy me a GPU" },
    { name: "description", content: "Every graphics card you can set as your goal, with today's price." },
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/catalog` },
  ];
}

export async function loader(): Promise<{ gpus: Gpu[] }> {
  return { gpus: await listActiveGpus(getDb(env.DB)) };
}

function checkedOn(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function CatalogPage({ gpus }: { gpus: readonly Gpu[] }): React.JSX.Element {
  return (
    <PageShell>
      <section className="center" aria-labelledby="catalog-h">
        <div className="block">
          <p className="kick">The catalog</p>
          <h1 id="catalog-h" className="page-h">The GPU catalog</h1>
          <p className="lead">Pick the card you need as your goal. Each price is checked once a day, so your goal follows what the card costs.</p>
          {gpus.length === 0 ? (
            <p className="fine">No cards in the catalog yet.</p>
          ) : (
            <div className="cards">
              {gpus.map((gpu) => (
                <article className="card" key={gpu.id}>
                  <div className="ic"><ChipIcon size={38} /></div>
                  <h2 className="card-h">{gpu.name}</h2>
                  <p>{gpu.maker} · {gpu.vramGb} GB</p>
                  <p className="fine">Price checked {checkedOn(gpu.priceCheckedAt)}</p>
                  <p className="price">
                    <span>{formatUsd(gpu.currentPriceCents)}</span>
                    <a href={`/dashboard?gpu=${encodeURIComponent(gpu.id)}`}>Set as my goal</a>
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}

export default function Catalog({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <CatalogPage gpus={loaderData.gpus} />;
}
