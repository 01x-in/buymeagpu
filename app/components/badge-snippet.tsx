import { useState } from "react";
import { badgeSnippet, type BadgeFormat } from "~/lib/goal";
import { ChipIcon } from "./chip-icon";

const TABS: ReadonlyArray<{ id: BadgeFormat; label: string }> = [
  { id: "md", label: "Markdown" },
  { id: "html", label: "HTML" },
];

/** The README badge code, with the handle from the hero filled in. */
export function BadgeSnippet({ handle }: { handle: string }): React.JSX.Element {
  const [format, setFormat] = useState<BadgeFormat>("md");
  const [copyLabel, setCopyLabel] = useState("Copy");
  const code = badgeSnippet(format, handle);
  const shown = handle || "yourname";
  const [before, ...rest] = code.split(shown);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Select the line to copy it");
    }
    setTimeout(() => setCopyLabel("Copy"), 1800);
  }

  return (
    <div className="term">
      <div className="term-top">
        <i /><i /><i />
        <div className="tabs" role="tablist" aria-label="Badge format">
          {TABS.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={format === t.id} onClick={() => setFormat(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <pre>
        {before}
        {rest.map((part, i) => (
          <span key={i}><span className="g">{shown}</span>{part}</span>
        ))}
      </pre>
      <div className="term-foot">
        <span className="badge">
          <span><ChipIcon size={16} />buy me a</span>
          <span>GPU</span>
        </span>
        <button className="copy" type="button" onClick={copy}>{copyLabel}</button>
      </div>
    </div>
  );
}
