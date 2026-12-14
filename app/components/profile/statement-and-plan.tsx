import type { ProfileDocument } from "~/lib/profile-document";
import { nb, type ProfileGoal, type ProfilePerson, shortCardName } from "./shared";

type Compare = NonNullable<ProfileDocument["compare"]>;
type Plan = NonNullable<ProfileDocument["plan"]>;

/**
 * True when the heading can be split into single letters without changing how it reads: Latin, Greek or Cyrillic
 * letters, digits, spaces and punctuation. Joining scripts (Arabic, Devanagari, ...) and combining marks lose their
 * shapes once each letter sits in its own span, so those headings skip the moment and stand as written.
 */
export function splitsIntoLetters(heading: string): boolean {
  return /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}]*$/u.test(heading.normalize("NFC"));
}

/** Today against the card, its heading set very large (the page's letters-assemble moment). */
export function Statement({ person, compare, goal, pronoun }: { person: ProfilePerson; compare: Compare; goal: ProfileGoal; pronoun: string }): React.JSX.Element {
  const heading = compare.heading ?? `From ${compare.todayGb ?? 0} GB to ${goal.vramGb} GB`;
  return (
    <section className="section" id="statement" data-moment={splitsIntoLetters(heading) ? "letters-assemble" : undefined} aria-labelledby="statement-h">
      <div className="wrap">
        <h2 id="statement-h" className="mo-la__type">{nb(heading)}</h2>
        <p className="mo-la__sub">What changes for {person.firstName}'s work once the card is on {pronoun} desk.</p>
        <ul className="rows rows--spec compare">
          <li><span className="rows__name">{compare.today.label}</span><span className="rows__value">{nb(compare.today.value)}</span></li>
          <li><span className="rows__name">{compare.funded.label}</span><span className="rows__value">{nb(compare.funded.value)}</span></li>
        </ul>
      </div>
    </section>
  );
}

/** The lanes diagram's spec, read by the kit's diagram.js. */
export function planDiagram(person: ProfilePerson, plan: Plan, goal: ProfileGoal): Record<string, unknown> {
  return {
    layout: "lanes",
    curve: "curve",
    alt: `The ${shortCardName(goal.gpuName)} runs ${person.firstName}'s queue: ${plan.jobs.map((j) => j.title.toLowerCase()).join("; ")}.`,
    input: { label: "GPU", icon: "ui:microchip", meta: `${goal.vramGb} GB` },
    core: { label: "Queue", icon: "ui:cpu" },
    lanes: plan.jobs.map((j) => ({ label: j.lane, icon: j.icon, meta: j.meta, done: true })),
    output: { label: plan.output?.label ?? "Hub", icon: plan.output?.icon ?? "hugging-face", done: true },
  };
}

/** JSON safe inside a script element: a "<" can never close it. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** What the card will run: three jobs, drawn as the lanes of one diagram. */
export function PlanSection({ person, plan, goal }: { person: ProfilePerson; plan: Plan; goal: ProfileGoal }): React.JSX.Element {
  return (
    <section className="section" id="plan" aria-labelledby="plan-h">
      <div className="wrap">
        <div className="grid">
          <div className="span-5 stack-5">
            <h2 id="plan-h">{person.firstName}'s plan for the {shortCardName(goal.gpuName)}</h2>
            <p className="t-lead">{plan.intro}</p>
            <ul className="rows">
              {plan.jobs.map((j, i) => <li key={i}><span className="rows__name">{j.title}</span><p>{j.detail}</p></li>)}
            </ul>
          </div>
          <div className="frame frame--split frame--lit span-6 start-7" style={{ "--ratio": "92%" }}>
            <div className="dg" data-diagram>
              <script type="application/json" dangerouslySetInnerHTML={{ __html: scriptJson(planDiagram(person, plan, goal)) }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
