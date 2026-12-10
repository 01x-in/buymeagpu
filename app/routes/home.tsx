import { useState } from "react";
import { AuthDialog } from "~/components/auth-dialog";
import { BadgeSnippet } from "~/components/badge-snippet";
import { ChipIcon, ChipSymbol } from "~/components/chip-icon";
import { ClaimForm } from "~/components/claim-form";
import { GoalPreview } from "~/components/goal-preview";
import { FEATURED_GPUS } from "~/data/featured-gpus";
import { formatUsd, SITE_ORIGIN } from "~/lib/goal";
import type { Route } from "./+types/home";

const START_URL = `${SITE_ORIGIN}/start`;
const CONTACT_EMAIL = "hello@buymeagpu.example"; // stand-in until the real address exists

export function meta(): Route.MetaDescriptors {
  return [
    { title: "Buy me a GPU: fund your next GPU" },
    {
      name: "description",
      content:
        "Pick a graphics card as your goal and let anyone chip in, from friends and followers to strangers. Payouts go straight to your Stripe account.",
    },
    { property: "og:type", content: "website" },
    { property: "og:title", content: "Buy me a GPU" },
    { property: "og:description", content: "Fund your next GPU. A page where your supporters chip in toward the card you need." },
    { property: "og:url", content: `${SITE_ORIGIN}/` },
    { property: "og:image", content: `${SITE_ORIGIN}/share.jpg` },
    { name: "twitter:card", content: "summary_large_image" },
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/` },
  ];
}

const FAQ: ReadonlyArray<{ q: string; a: string }> = [
  { q: "Who holds the money?", a: "Stripe pays each contribution into your own account. Buy me a GPU never holds it." },
  { q: "Which cards can I pick?", a: "Any card in the catalog. It comes from retailers' listings, and each price is checked once a day." },
  { q: "What if the price changes?", a: "Your goal follows the daily price check, so supporters always see what the card costs today." },
  { q: "Why sign in with GitHub?", a: "So supporters can see whose page it is and which projects you maintain." },
  { q: "What does it cost?", a: "Starting a GPU goal is free." },
];

export function Landing(): React.JSX.Element {
  const [handle, setHandle] = useState("");
  const [authClaim, setAuthClaim] = useState<string | null>(null);

  return (
    <>
      <ChipSymbol />
      <a className="skip" href="#main">Skip to content</a>

      <div className="wrap">
        <nav className="top" aria-label="Main">
          <a href="#top" className="logo" id="top"><ChipIcon size={34} />Buy me a GPU</a>
          <div className="links"><a href="#how">How it works</a><a href="#catalog">Catalog</a><a href="#faq">FAQ</a></div>
          <div className="navr">
            {/* People search arrives with goal pages (milestone 2); the field is in place for the design. */}
            <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <label htmlFor="q" className="sr">Search people</label>
              <input id="q" type="search" placeholder="Search people" autoComplete="off" />
            </form>
            <button className="user" type="button" aria-haspopup="dialog" aria-label="Log in or sign up" onClick={() => setAuthClaim("")}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0b0b0b" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6" />
              </svg>
            </button>
          </div>
        </nav>

        <main id="main">
          <header className="hero">
            <p className="tagline"><span className="dollar" aria-hidden="true">💰</span>Every contribution goes straight to your Stripe account</p>
            <h1>Fund your next <em>training run</em></h1>
            <p className="sub">Pick a GPU as your goal and share your page. Anyone can chip in, whether they're friends, followers or strangers!</p>
            <ClaimForm handle={handle} onHandleChange={setHandle} onClaim={setAuthClaim} />
            <p className="free">It's free and takes less than a minute.</p>
          </header>
        </main>
      </div>

      <div className="wrap">
        <section id="how" aria-labelledby="how-h">
          <div className="block tint split">
            <div>
              <p className="kick">Your goal page</p>
              <h2 id="how-h">Show people the card you're saving for.</h2>
              <p className="lead">
                Set a real GPU as your goal and share one link. Whether you're a student, a researcher or an open-source
                maintainer, your supporters see exactly what they're funding and how close you are.
              </p>
              <ul className="ticks">
                <li>Your goal is a real card at today's price, not a vague target</li>
                <li>Every supporter sees how much of the card their money covers</li>
                <li>Payouts go straight to your Stripe account. We never hold the money.</li>
              </ul>
            </div>
            <GoalPreview goal={{ gpuName: "GeForce RTX 5090", vramGb: 32, priceCents: 199_900, raisedCents: 124_000 }} />
          </div>
        </section>

        <section id="catalog" className="center" aria-labelledby="catalog-h">
          <div className="block">
            <p className="kick">The catalog</p>
            <h2 id="catalog-h">Pick the card you need.</h2>
            <p className="lead">Cards come from retailers' listings. Each price is checked once a day, so your goal follows what the card costs.</p>
            <div className="cards">
              {FEATURED_GPUS.map((gpu) => (
                <article className="card" key={gpu.id}>
                  <div className="ic"><ChipIcon size={38} /></div>
                  <h3>{gpu.name}</h3>
                  <p>{gpu.vramGb} GB. {gpu.blurb}</p>
                  <p className="price"><span>{formatUsd(gpu.listPriceCents)}</span><a href={START_URL}>Set as my goal</a></p>
                </article>
              ))}
            </div>
            <p className="fine">List prices shown. Your goal uses the price from the latest daily check.</p>
          </div>
        </section>

        <section id="steps" aria-labelledby="steps-h">
          <div className="block tint center">
            <p className="kick">How it works</p>
            <h2 id="steps-h">From goal to GPU in 3 steps.</h2>
            <div className="steps">
              <div className="step"><div className="n">1</div><h3>Pick a card</h3><p>Sign in with <img src="/icons/github.svg" alt="" width={18} height={18} /> GitHub and set any card in the catalog as your goal.</p></div>
              <div className="step"><div className="n">2</div><h3>Share your page</h3><p>Put your link in your README, docs or CLI. Supporters choose $5, $25, $100 or their own amount.</p></div>
              <div className="step"><div className="n">3</div><h3>Buy the card</h3><p>Money reaches your <img src="/icons/stripe.svg" alt="Stripe" width={38} height={16} /> account as it arrives. Order the card once it is funded.</p></div>
            </div>
          </div>
        </section>

        <section id="badge" aria-labelledby="badge-h">
          <div className="block embed">
            <div>
              <p className="kick">For your README</p>
              <h2 id="badge-h">One line in your README.</h2>
              <p className="lead">The badge shows your card and how much is funded, and links to your page. Every <code>git clone</code> is a chance at your GPU.</p>
            </div>
            <BadgeSnippet handle={handle} />
          </div>
        </section>

        <section id="faq" className="center" aria-labelledby="faq-h">
          <div className="block" style={{ paddingBottom: 20 }}>
            <p className="kick">FAQ</p>
            <h2 id="faq-h">Questions about Buy me a GPU.</h2>
            <div className="faq">
              {FAQ.map((item) => (
                <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section className="final" aria-labelledby="final-h">
          <ChipIcon size={72} style={{ marginBottom: 16 }} />
          <h2 id="final-h">Your next project deserves a GPU.</h2>
          <p>Free to start. Sign in with GitHub.</p>
          <a className="pill lg" href={START_URL}>Start my GPU goal</a>
        </section>

        <footer>
          <span>© 2026 Buy me a GPU · Product names are trademarks of their owners.</span>
          <nav aria-label="Footer">
            <a href="#how">How it works</a><a href="#catalog">Catalog</a><a href="#faq">FAQ</a>
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </nav>
        </footer>
      </div>

      <AuthDialog claim={authClaim} onClose={() => setAuthClaim(null)} />
    </>
  );
}

export default function Home(): React.JSX.Element {
  return <Landing />;
}
