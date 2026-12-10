import { useState } from "react";
import { coversLabel, formatUsd } from "~/lib/goal";
import { ChipIcon } from "./chip-icon";

const PRESETS_CENTS = [500, 2_500, 10_000] as const;

export type PreviewGoal = {
  gpuName: string;
  vramGb: number;
  priceCents: number;
  raisedCents: number;
};

/** A preview of a goal page as supporters see it. Paying is not wired up yet (milestone 3). */
export function GoalPreview({ goal }: { goal: PreviewGoal }): React.JSX.Element {
  const [amountCents, setAmountCents] = useState<number>(2_500);
  const [custom, setCustom] = useState("");
  const [note, setNote] = useState("This is how your page looks to supporters.");
  const pct = Math.round((goal.raisedCents / goal.priceCents) * 100);

  return (
    <form
      className="widget"
      id="give"
      aria-labelledby="give-h"
      onSubmit={(e) => {
        e.preventDefault();
        setNote("On your live page, this button takes supporters to Stripe to pay.");
      }}
    >
      <p className="url">buymeagpu.com/yourname</p>
      <div className="goal">
        <ChipIcon size={56} />
        <div>
          <b>{goal.gpuName}</b>
          <small>{goal.vramGb} GB · list price {formatUsd(goal.priceCents)}</small>
        </div>
      </div>
      <div className="bar" role="img" aria-label={`${pct}% funded`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <p className="raised">
        <span><strong>{formatUsd(goal.raisedCents)}</strong> of {formatUsd(goal.priceCents)}</span>
        <span>{pct}% funded</span>
      </p>

      <h3 id="give-h">Chip in for the card</h3>
      <div className="amts" role="group" aria-label="Amount">
        {PRESETS_CENTS.map((cents) => (
          <button
            key={cents}
            className="amt"
            type="button"
            aria-pressed={custom === "" && amountCents === cents}
            onClick={() => {
              setCustom("");
              setAmountCents(cents);
            }}
          >
            {formatUsd(cents)}
          </button>
        ))}
        <span className="other">
          <label htmlFor="custom">Other $</label>
          <input
            id="custom"
            inputMode="numeric"
            autoComplete="off"
            value={custom}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
              setCustom(digits);
              const dollars = Number.parseInt(digits, 10);
              if (dollars > 0) setAmountCents(dollars * 100);
            }}
          />
        </span>
      </div>
      <p className="covers" aria-live="polite">{coversLabel(amountCents, goal.priceCents)}</p>
      <div className="field">
        <label htmlFor="g-name">Your name or GitHub handle</label>
        <input id="g-name" autoComplete="nickname" />
      </div>
      <div className="field">
        <label htmlFor="g-note">A note for the engineer</label>
        <textarea id="g-note" rows={2} />
      </div>
      <button className="pill lg" type="submit">Chip in {formatUsd(amountCents)}</button>
      <p className="note" role="status">{note}</p>
    </form>
  );
}
