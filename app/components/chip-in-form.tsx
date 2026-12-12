import { useState } from "react";
import { Form } from "react-router";
import { coversLabel, customAmount, formatUsd } from "~/lib/goal";

const PRESET_DOLLARS = [5, 25, 100] as const;

type ChipInFormProps = { handle: string; targetCents: number; error: string | null };

/** The real chip-in box on a goal page. Posts to the page's action, which starts Stripe Checkout. */
export function ChipInForm({ handle, targetCents, error }: ChipInFormProps): React.JSX.Element {
  const [preset, setPreset] = useState(25);
  const [custom, setCustom] = useState("");
  const parsed = customAmount(custom);
  // A custom amount wins when it's valid; an invalid one blocks the button instead of being rewritten.
  const dollars = parsed.ok ? (parsed.dollars ?? preset) : null;

  return (
    <Form method="post" className="widget" aria-labelledby="give-h">
      <input type="hidden" name="handle" value={handle} />
      <input type="hidden" name="amount" value={dollars ?? custom} />
      <h3 id="give-h">Chip in for the card</h3>
      <div className="amts" role="group" aria-label="Amount">
        {PRESET_DOLLARS.map((d) => (
          <button
            key={d}
            className="amt"
            type="button"
            aria-pressed={parsed.ok && parsed.dollars === null && preset === d}
            onClick={() => {
              setCustom("");
              setPreset(d);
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
            maxLength={8}
            value={custom}
            aria-invalid={parsed.ok ? undefined : true}
            aria-describedby="custom-err"
            onChange={(e) => setCustom(e.target.value)}
          />
        </span>
      </div>
      <p className="covers" aria-live="polite">{dollars ? coversLabel(dollars * 100, targetCents) : ""}</p>
      <p className="err" id="custom-err" role="status">{parsed.ok ? "" : parsed.message}</p>
      <div className="field">
        <label htmlFor="g-name">Your name or GitHub handle</label>
        <input id="g-name" name="name" autoComplete="nickname" maxLength={60} />
      </div>
      <div className="field">
        <label htmlFor="g-note">A note for {handle}</label>
        <textarea id="g-note" name="note" rows={2} maxLength={280} />
      </div>
      <button className="pill lg" type="submit" disabled={dollars === null}>
        {dollars ? `Chip in ${formatUsd(dollars * 100)}` : "Chip in"}
      </button>
      <p className="err" role="status">{error ?? ""}</p>
      <p className="note">You'll pay on Stripe. The money goes straight to {handle}'s account.</p>
    </Form>
  );
}
