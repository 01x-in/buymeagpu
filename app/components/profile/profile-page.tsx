import { useEffect } from "react";
import type { ProfileDocument } from "~/lib/profile-document";
import { ChipInSection } from "./chip-in";
import { ProfileHero } from "./hero";
import { ProjectsWindow } from "./projects-window";
import { KIT, type ProfileChipIn, type ProfileGoal, type ProfilePerson, shortCardName, usd } from "./shared";
import { PlanSection, Statement } from "./statement-and-plan";
import { WritingSection, writingNoun } from "./writing";

export type ProfilePageProps = {
  person: ProfilePerson;
  /** The published document; null before the owner publishes one, which still gives a whole page. */
  doc: ProfileDocument | null;
  goal: ProfileGoal;
  latest: ProfileChipIn[];
  acceptingPayments: boolean;
  chipInError: string | null;
  /** false holds the kit's scripts back (the editor's preview sets it once its draft is in place). */
  kitScripts?: boolean;
};

/** The kit's scripts: the effect, the moment, the diagram, the hero's small card and the nav. */
export const KIT_SCRIPTS = ["system.js", "motion/motion.js", "layout/layout.js", "diagrams/mount.js"];

/**
 * Loads the kit's scripts once React has hydrated the page, so the DOM they change (a canvas in the hero,
 * the letters of the statement, the diagram) is never part of hydration. Those sections hold no state, so
 * React never renders over the kit's changes.
 */
export function useKitScripts(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    for (const src of KIT_SCRIPTS) {
      const url = `${KIT}/${src}`;
      if (document.querySelector(`script[data-kit="${url}"]`)) continue;
      const script = document.createElement("script");
      script.type = "module";
      script.src = url;
      script.dataset.kit = url;
      document.body.appendChild(script);
    }
  }, [enabled]);
}

/** One person's public page on Buy me a GPU (docs/plan-profile-editor.md). */
export function ProfilePage({ person, doc, goal, latest, acceptingPayments, chipInError, kitScripts = true }: ProfilePageProps): React.JSX.Element {
  useKitScripts(kitScripts);
  const pronoun = doc?.pronoun ?? "their";
  const card = shortCardName(goal.gpuName);
  const left = Math.max(0, goal.targetCents - goal.raisedCents);
  const papersNoun = doc?.writing ? writingNoun(doc.writing) : null;
  const nav: Array<[string, string]> = [];
  if (doc?.projects) nav.push(["work", "Projects"]);
  if (doc?.plan) nav.push(["plan", "Plan"]);
  if (doc?.writing && papersNoun) nav.push(["papers", papersNoun[0]?.toUpperCase() + papersNoun.slice(1)]);
  return (
    <>
      <header className="nav nav--centre">
        <div className="wrap nav__bar">
          <a className="skip-link" href="#top">Skip to content</a>
          <a className="nav__logo" href="/"><img src="/favicon.svg" alt="" width={28} height={28} />Buy me a GPU</a>
          <nav className="nav__links" aria-label="Main">
            {nav.map(([id, word]) => <div className="nav__item" key={id}><a className="nav__link" href={`#${id}`}>{word}</a></div>)}
          </nav>
          <div className="nav__actions"><a className="btn btn--primary" href="#chip-in">Chip in for the GPU</a></div>
          <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        </div>
      </header>

      <main id="top">
        <ProfileHero person={person} doc={doc} goal={goal} latest={latest} />
        {doc?.projects && <ProjectsWindow person={person} projects={doc.projects} papersNoun={papersNoun} />}
        {doc?.compare && <Statement person={person} compare={doc.compare} goal={goal} pronoun={pronoun} />}
        {doc?.plan && <PlanSection person={person} plan={doc.plan} goal={goal} />}
        <ChipInSection person={person} goal={goal} pronoun={pronoun} acceptingPayments={acceptingPayments} error={chipInError} />
        {doc?.writing && <WritingSection person={person} writing={doc.writing} links={doc.links ?? []} />}
      </main>

      <footer className="footer closing footer--dark ground-inverse" id="contact" aria-labelledby="close-h">
        <div className="wrap">
          <div className="closing__cta close--type">
            <div className="section-head">
              <h2 id="close-h">{left > 0 ? `The ${card} is ${usd(left)} away` : `The ${card} is funded`}</h2>
              <p>Every chip-in goes straight to {person.firstName}'s Stripe account.</p>
            </div>
            <a className="btn btn--primary btn--xl" href="#chip-in">Chip in for the GPU</a>
          </div>
          <div className="closing__links">
            <div className="grid">
              <div className="span-4 stack-4">
                <a className="nav__logo" href="/"><img src="/favicon.svg" alt="" width={28} height={28} />Buy me a GPU</a>
                <p className="footer__lede">Pick a graphics card as your goal and let the people who use your work chip in.</p>
              </div>
              {nav.length > 0 && (
                <div className="span-2 start-7 footer__col"><h3>This page</h3><ul>{nav.map(([id, word]) => <li key={id}><a href={`#${id}`}>{word}</a></li>)}</ul></div>
              )}
              <div className="span-3 start-10 footer__col"><h3>Buy me a GPU</h3><ul><li><a href="/start">Start your own GPU goal</a></li><li><a href="/catalog">See the GPU catalog</a></li></ul></div>
            </div>
            <div className="footer__legal">
              <span>© 2026 Buy me a GPU</span>
              <span>Product names and logos are trademarks of their owners</span>
            </div>
          </div>
        </div>
      </footer>

      <nav className="actionbar" aria-label="Quick actions">
        <a className="btn btn--primary" href="#chip-in">Chip in for the GPU</a>
      </nav>
    </>
  );
}
