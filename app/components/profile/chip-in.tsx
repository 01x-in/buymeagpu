import { useState } from "react";
import { Form } from "react-router";
import { coversLabel, customAmount, formatUsd } from "~/lib/goal";
import { iconOf, KIT, percent, type ProfileGoal, type ProfilePerson, usd } from "./shared";

const PRESET_DOLLARS = [5, 25, 100] as const;

type ChipInProps = { person: ProfilePerson; goal: ProfileGoal; pronoun: string; acceptingPayments: boolean; error: string | null };

/** The chip-in box beside the goal card. Posts to the page's own action, which starts Stripe Checkout. */
export function ChipInSection({ person, goal, pronoun, acceptingPayments, error }: ChipInProps): React.JSX.Element {
  const pct = percent(goal.raisedCents, goal.targetCents);
  const left = Math.max(0, goal.targetCents - goal.raisedCents);
  const maker = iconOf(goal.maker);
  return (
    <section className="section" id="chip-in" aria-labelledby="chip-h">
      <div className="wrap">
        <div className="grid">
          <div className="span-5 stack-5">
            <h2 id="chip-h">Chip in for {person.firstName}'s card</h2>
            <p className="t-lead">Pick an amount, add your name and a note, then pay by card on Stripe. {person.firstName} sees your note on {pronoun} dashboard.</p>
            <div className="frame frame--lit goal-frame" role="img" aria-label={`The goal: a ${goal.gpuName} with ${goal.vramGb} GB at ${usd(goal.targetCents)} today, ${usd(goal.raisedCents)} raised and ${usd(left)} still needed`}>
              <div className="d-card goal-card" aria-hidden="true">
                <div className="goal-card__head">
                  {maker && <span className="ic-tile ic-tile--40 ic-tile--wide"><img className={`ic ic-40 ${maker.shape}`} src={`${KIT}/icons/${maker.file}`} alt="" /></span>}
                  <div><b>{goal.gpuName}</b><small>{goal.vramGb} GB, price checked today</small></div>
                  <span className="goal-card__price">{usd(goal.targetCents)}</span>
                </div>
                <div className="d-bar" style={{ "--v": `${pct}%` }}><i /></div>
                <div className="d-goal__nums"><span><b>{usd(goal.raisedCents)}</b> raised</span><span>{usd(left)} to go</span></div>
              </div>
            </div>
          </div>
          <div className="card span-6 start-7">
            {acceptingPayments ? (
              <ChipInForm person={person} targetCents={goal.targetCents} error={error} />
            ) : (
              <div className="stack-4">
                <h3>Chip in for the card</h3>
                <p>{person.firstName} hasn't finished setting up payouts yet. Check back soon.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The amounts, a custom amount, a name and a note; the fields the page's action reads (payments.ts parseChipIn). */
function ChipInForm({ person, targetCents, error }: { person: ProfilePerson; targetCents: number; error: string | null }): React.JSX.Element {
  const [preset, setPreset] = useState<number | "other">(25);
  const [custom, setCustom] = useState("");
  const parsed = customAmount(preset === "other" ? custom : "");
  const dollars = preset === "other" ? (parsed.ok ? parsed.dollars : null) : preset;
  return (
    <Form method="post" className="form" aria-label="Chip in for the card">
      <input type="hidden" name="handle" value={person.handle} />
      <input type="hidden" name="amount" value={dollars ?? custom} />
      <fieldset className="amounts">
        <legend>Amount</legend>
        <div className="amounts__row">
          {PRESET_DOLLARS.map((d) => (
            <label key={d}>
              <input type="radio" name="preset" value={d} checked={preset === d} onChange={() => setPreset(d)} />${d}
            </label>
          ))}
          <label><input type="radio" name="preset" value="other" checked={preset === "other"} onChange={() => setPreset("other")} />Other</label>
        </div>
      </fieldset>
      <p className="covers" aria-live="polite">{dollars ? `${coversLabel(dollars * 100, targetCents)}.` : "Write an amount to see what it covers."}</p>
      {preset === "other" && (
        <div className="field field--full">
          <label htmlFor="g-other">Your own amount, in dollars</label>
          <input id="g-other" inputMode="numeric" autoComplete="off" maxLength={8} value={custom} aria-invalid={parsed.ok ? undefined : true} aria-describedby="g-other-err" onChange={(e) => setCustom(e.target.value)} />
          <p className="field__error" id="g-other-err" hidden={parsed.ok}>{parsed.ok ? "" : parsed.message}</p>
        </div>
      )}
      <div className="field field--full">
        <label htmlFor="g-name">Your name</label>
        <input id="g-name" name="name" autoComplete="name" maxLength={60} />
      </div>
      <div className="field field--full">
        <label htmlFor="g-note">A note for {person.firstName}</label>
        <textarea id="g-note" name="note" rows={3} maxLength={280} />
      </div>
      <div className="btn-row">
        <button className="btn btn--primary" type="submit" disabled={dollars === null}>{dollars ? `Chip in ${formatUsd(dollars * 100)}` : "Chip in"}</button>
      </div>
      <p className="form__status" role="status">{error ?? ""}</p>
      <p className="t-small">The money goes to {person.firstName}'s Stripe account. Buy me a GPU never holds it.</p>
    </Form>
  );
}
