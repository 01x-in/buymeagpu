import { useState } from "react";
import { Form } from "react-router";
import { coversLabel, formatUsd } from "~/lib/goal";

const PRESET_DOLLARS = [5, 25, 100] as const;

type ChipInFormProps = { handle: string; targetCents: number; error: string | null };

/** The real chip-in box on a goal page. Posts to the page's action, which starts Stripe Checkout. */
export function ChipInForm({ handle, targetCents, error }: ChipInFormProps): React.JSX.Element {
  const [dollars, setDollars] = useState(25);
  const [custom, setCustom] = useState("");

  return (
    <Form method="post" className="widget" aria-labelledby="give-h">
      <input type="hidden" name="handle" value={handle} />
      <input type="hidden" name="amount" value={dollars} />
      <h3 id="give-h">Chip in for the card</h3>
      <div className="amts" role="group" aria-label="Amount">
        {PRESET_DOLLARS.map((d) => (
          <button
            key={d}
            className="amt"
            type="button"
            aria-pressed={custom === "" && dollars === d}
            onClick={() => {
              setCustom("");
              setDollars(d);
            }}
          >
            ${d}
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
              const n = Number.parseInt(digits, 10);
              if (n > 0) setDollars(n);
            }}
          />
        </span>
      </div>
      <p className="covers" aria-live="polite">{coversLabel(dollars * 100, targetCents)}</p>
      <div className="field">
        <label htmlFor="g-name">Your name or GitHub handle</label>
        <input id="g-name" name="name" autoComplete="nickname" maxLength={60} />
      </div>
      <div className="field">
        <label htmlFor="g-note">A note for {handle}</label>
        <textarea id="g-note" name="note" rows={2} maxLength={280} />
      </div>
      <button className="pill lg" type="submit">Chip in {formatUsd(dollars * 100)}</button>
      <p className="err" role="status">{error ?? ""}</p>
      <p className="note">You'll pay on Stripe. The money goes straight to {handle}'s account.</p>
    </Form>
  );
}
