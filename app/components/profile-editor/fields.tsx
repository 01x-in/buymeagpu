import { useId } from "react";

export type Option = readonly [value: string, label: string];

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  max?: number;
  help?: string;
  placeholder?: string;
  prefix?: string;
  kind?: "text" | "area" | "select" | "number";
  options?: readonly Option[];
  rows?: number;
};

/** One labelled field with its character count and its error under it (system.md, Forms). */
export function Field({ label, value, onChange, error, max, help, placeholder, prefix, kind = "text", options = [], rows = 3 }: FieldProps): React.JSX.Element {
  const id = useId();
  const over = max !== undefined && value.length > max;
  const describedBy = [help ? `${id}-help` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  const common = { id, value, "aria-invalid": error || over ? true : undefined, "aria-describedby": describedBy, placeholder };
  let input: React.JSX.Element;
  if (kind === "select") {
    input = (
      <select {...common} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    );
  } else if (kind === "area") {
    input = <textarea {...common} rows={rows} onChange={(e) => onChange(e.target.value)} />;
  } else {
    input = <input {...common} type="text" inputMode={kind === "number" ? "decimal" : undefined} autoComplete="off" onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <div className="f">
      <div className="f__top">
        <label htmlFor={id}>{label}</label>
        {max !== undefined && <span className={`f__count${over ? " is-over" : ""}`} aria-hidden="true">{value.length}/{max}</span>}
      </div>
      {prefix ? <div className="f__prefix"><span>{prefix}</span>{input}</div> : input}
      {help && <p className="f__help" id={`${id}-help`}>{help}</p>}
      {error && <p className="f__error" id={`${id}-err`}>{error}</p>}
    </div>
  );
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }): React.JSX.Element {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch__track" aria-hidden="true" />
      {label}
    </label>
  );
}

const ARROWS = { up: "M8 12V4M4 8l4-4 4 4", down: "M8 4v8M4 8l4 4 4-4", del: "M3 4.5h10M6.5 4.5V3h3v1.5M5 4.5l.5 8.5h5l.5-8.5", chev: "M4 6l4 4 4-4" } as const;

function Glyph({ name }: { name: keyof typeof ARROWS }): React.JSX.Element {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d={ARROWS[name]} /></svg>;
}

type ListProps<T> = {
  items: T[];
  min?: number;
  max: number;
  addLabel: string;
  title: (item: T) => string;
  icon?: (item: T) => string | null;
  onAdd: () => void;
  onMove: (index: number, by: -1 | 1) => void;
  onRemove: (index: number) => void;
  render: (item: T, index: number) => React.ReactNode;
  open: Set<number>;
  onToggle: (index: number) => void;
};

/** A list of small cards that open: add, move up and down, remove, within the schema's counts. */
export function ItemList<T>({ items, min = 0, max, addLabel, title, icon, onAdd, onMove, onRemove, render, open, onToggle }: ListProps<T>): React.JSX.Element {
  return (
    <div className="list">
      {items.map((item, i) => {
        const src = icon?.(item) ?? null;
        const name = title(item) || "New item";
        return (
          <div className={`item${open.has(i) ? " is-open" : ""}`} key={i}>
            <div className="item__head">
              <span className="item__num">{i + 1}</span>
              {src && <img src={src} alt="" />}
              <span className="item__name">{name}</span>
              <button type="button" className="icon-btn" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => onMove(i, -1)}><Glyph name="up" /></button>
              <button type="button" className="icon-btn" aria-label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => onMove(i, 1)}><Glyph name="down" /></button>
              <button type="button" className="icon-btn" aria-label={`Remove ${name}`} disabled={items.length <= min} onClick={() => onRemove(i)}><Glyph name="del" /></button>
              <button type="button" className="icon-btn item__toggle" aria-label={`Edit ${name}`} aria-expanded={open.has(i)} onClick={() => onToggle(i)}><Glyph name="chev" /></button>
            </div>
            {open.has(i) && <div className="item__body">{render(item, i)}</div>}
          </div>
        );
      })}
      <button type="button" className="add" disabled={items.length >= max} onClick={onAdd}>{items.length >= max ? `${max} at most` : `+ ${addLabel}`}</button>
    </div>
  );
}
