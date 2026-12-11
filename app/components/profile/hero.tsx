import type { ProfileDocument } from "~/lib/profile-document";
import { fullName, iconOf, initials, KIT, percent, type ProfileChipIn, type ProfileGoal, type ProfilePerson, shortCardName, sourceName, usd } from "./shared";

type HeroProps = { person: ProfilePerson; doc: ProfileDocument | null; goal: ProfileGoal; latest: ProfileChipIn[] };

const AVATAR_GROUNDS = ["#e3f0c8", "#e6e9ef", "#f3e9d8", "#eceae4"];

/** The first screen: who, the card, the goal window with the latest chip-ins, and a chip-in being paid. */
export function ProfileHero({ person, doc, goal, latest }: HeroProps): React.JSX.Element {
  const name = fullName(person);
  const card = shortCardName(goal.gpuName);
  const pronoun = doc?.pronoun ?? "their";
  const pct = percent(goal.raisedCents, goal.targetCents);
  const lead = doc?.lead ?? `${person.firstName} is raising money for a ${goal.gpuName}.`;
  const linked = (doc?.links ?? []).slice(0, 3);
  const afterYours = percent(goal.raisedCents + 2500, goal.targetCents);
  return (
    <section className="hero hero--collage" data-enter aria-labelledby="hero-h">
      <div className="wrap">
        <div className="hero-text grid hero__grid">
          <div className="hero__text span-5">
            <h1 id="hero-h">{name}'s {card} GPU fund</h1>
            <p className="hero__lead">{lead} Every dollar goes straight to {pronoun} Stripe account.</p>
            <div className="btn-row">
              <a className="btn btn--primary" href="#chip-in">Chip in for the GPU</a>
              {doc?.projects && <a className="btn btn--secondary" href="#work">See {person.firstName}'s work</a>}
            </div>
            <p className="hero__proof">
              {doc?.role ? `${doc.role}. ` : ""}
              <span className="t-mono">{usd(goal.raisedCents)}</span> of <span className="t-mono">{usd(goal.targetCents)}</span> raised from {goal.supporters} supporters.
            </p>
          </div>
          <div
            className="hero__art span-6 start-7"
            data-fx="silk-folds"
            data-fx-seed={(person.handle.length * 7) % 31}
            role="img"
            aria-label={`${person.firstName}'s goal: a ${goal.gpuName} at ${usd(goal.targetCents)}, ${usd(goal.raisedCents)} raised, with the latest chip-ins and a $25 chip-in being paid`}
          >
            <div className="ly-piece ly-piece--main d-win" aria-hidden="true">
              <div className="d-win__bar"><span className="d-win__dots"><i /><i /><i /></span><span>buymeagpu.com/{person.handle}</span></div>
              <div className="d-win__body">
                <div className="d-side">
                  <span className="is-on"><i />Goal</span><span><i />Supporters</span><span><i />Projects</span><span><i />Papers</span>
                  {linked.length > 0 && <span className="d-side__label">Linked</span>}
                  {linked.map((l, i) => {
                    const icon = iconOf(l.source);
                    return <span key={i}>{icon && <img src={`${KIT}/icons/${icon.file}`} alt="" />}{sourceName(l.source).replace("Google ", "")}</span>;
                  })}
                </div>
                <div className="d-main">
                  <div className="d-main__head"><div><h4>{goal.gpuName}, {goal.vramGb} GB</h4><small>Price checked today</small></div><span className="d-chip">Active</span></div>
                  <div className="d-goal">
                    <div className="d-goal__nums"><span><b>{usd(goal.raisedCents)}</b> raised</span><span>of {usd(goal.targetCents)}</span></div>
                    <div className="d-bar" style={{ "--v": `${pct}%` }}><i /></div>
                    <div className="d-goal__nums"><span>{pct}% funded</span><span>{goal.supporters} supporters</span></div>
                  </div>
                  <div className="d-tabs"><span className="is-on">Latest chip-ins</span><span>Top notes</span></div>
                  <div className="d-rows">
                    {latest.map((c, i) => (
                      <div className="d-row" key={i}>
                        <span className="d-av" style={{ background: AVATAR_GROUNDS[i % AVATAR_GROUNDS.length] }}>{initials(c.name ?? "Anonymous")}</span>
                        <div><b>{c.name ?? "Anonymous"}</b><small>{c.note ?? "No note"}</small></div>
                        <span className="num">{usd(c.amountCents)}</span>
                        <span className="d-chip">Paid</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="ly-piece ly-piece--note d-card" aria-hidden="true" data-ly-steps="700">
              <div className="d-card__row"><h5>Your chip-in, $25</h5><span className="d-chip" data-step data-step-at="4">Paid</span></div>
              <div className="d-note__line" data-step><i>✓</i><span><b>$25</b> covers {coverShare(2500, goal.targetCents)}</span></div>
              <div className="d-note__line" data-step><i>✓</i><span>Paid by card on Stripe Checkout</span></div>
              <div className="d-note__line" data-step><i>✓</i><span>Goal now at <b>{afterYours}%</b></span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "1.6% of the card", or "the whole card" */
export function coverShare(cents: number, priceCents: number): string {
  if (cents >= priceCents) return "the whole card";
  return `${Math.max(0.1, Math.round((cents / priceCents) * 1000) / 10)}% of the card`;
}
