import { useCallback, useEffect, useRef, useState } from "react";
import { KIT } from "~/components/profile/shared";
import { addItem, BLANK_SECTIONS, type Draft, getPath, moveItem, type OptionalSection, removeItem, setPath, toggleSection } from "~/lib/editor-state";
import { ACCOUNT_SOURCES, type ProfileDocument, UI_GLYPHS } from "~/lib/profile-document";
import { applyTemplate, isEmptyDraft, PROFILE_TEMPLATES, type TemplateId, templateById } from "~/lib/profile-templates";
import { Field, ItemList, type Option, Switch } from "./fields";

export type EditorIdentity = { handle: string; title: string | null; firstName: string | null; lastName: string | null };
export type EditorChipIn = { id: string; name: string | null; note: string | null; noteHidden: boolean; amountCents: number };
export type EditorProps = {
  identity: EditorIdentity;
  page: { draft: ProfileDocument | null; published: ProfileDocument | null; version: number; unpublished: boolean };
  supporters: EditorChipIn[];
  /** Where the editor sends its JSON (the resource route). */
  api: string;
  /** The preview pane, drawn beside the form (P-08). */
  preview?: React.ReactNode;
  /** Tells the preview what changed: the draft as typed, and the section being edited. */
  onDraftChange?: (draft: Draft, identity: EditorIdentity) => void;
  onFocusSection?: (target: string) => void;
};

const TITLES: readonly Option[] = [["", "None"], ["Dr", "Dr"], ["Prof", "Prof"], ["Mr", "Mr"], ["Mrs", "Mrs"], ["Ms", "Ms"], ["Miss", "Miss"], ["Mx", "Mx"]];
const SOURCES: readonly Option[] = Object.entries(ACCOUNT_SOURCES).map(([id, s]) => [id, s.name] as const);
const ICONS: readonly Option[] = [...SOURCES, ["pytorch", "PyTorch"], ...UI_GLYPHS.map((g) => [`ui:${g}`, g.replace("-", " ")] as const)];
const PRONOUNS: readonly Option[] = [["their", "their"], ["his", "his"], ["her", "her"]];

const iconSrc = (id: unknown): string | null => {
  if (typeof id !== "string") return null;
  return id.startsWith("ui:") ? `${KIT}/icons/ui-${id.slice(3)}.svg` : `${KIT}/icons/${id}.svg`;
};
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const list = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null) : []);
const csv = (v: unknown): string => (Array.isArray(v) ? v.join(", ") : "");
const toNumber = (s: string): number | string => (s.trim() === "" ? "" : Number.isFinite(Number(s)) ? Number(s) : s);

type Saved = "idle" | "saving" | "saved" | "incomplete" | "failed";

type ApiResult = { status: number; json: Record<string, unknown> };

/** POSTs to the editor's API. A request that never gets an answer (offline, DNS, CORS) comes back as status 0. */
async function send(api: string, body: unknown): Promise<ApiResult> {
  let res: Response;
  try {
    res = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  } catch {
    return { status: 0, json: {} };
  }
  const json: unknown = await res.json().catch(() => ({}));
  return { status: res.status, json: typeof json === "object" && json !== null ? Object.fromEntries(Object.entries(json)) : {} };
}

/** Runs `task` after every task queued before it has finished, so two saves never race. */
function enqueue<T>(queue: React.MutableRefObject<Promise<unknown>>, task: () => Promise<T>): Promise<T> {
  const next = queue.current.then(task, task);
  queue.current = next;
  return next;
}

type CsvParse = { ok: true; list: Array<string | number> } | { ok: false; bad: string };

/** Splits on commas and drops blank entries. In a number list, any entry that isn't a number fails the whole list. */
const parseCsv = (s: string, numbers: boolean): CsvParse => {
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  if (!numbers) return { ok: true, list: parts };
  const bad = parts.find((p) => !Number.isFinite(Number(p)));
  return bad === undefined ? { ok: true, list: parts.map(Number) } : { ok: false, bad };
};
const sameList = (a: readonly unknown[], b: unknown): boolean =>
  (Array.isArray(b) ? b : []).length === a.length && a.every((x, i) => Array.isArray(b) && b[i] === x);

/**
 * A comma-separated list. The input keeps what the owner typed, trailing comma and all, and the draft gets the
 * parsed list; the text is only rebuilt when the list changes from outside (a template, a section switched back on).
 * A number list with a word in it is not sent at all: the field says which entry to fix, rather than saving the
 * numbers around it and showing "Saved" for a value that would vanish on reload.
 */
function CsvField({ label, help, error, value, numbers, onChange, onValidity }: { label: string; help: string; error?: string; value: unknown; numbers: boolean; onChange: (list: Array<string | number>) => void; onValidity: (valid: boolean) => void }): React.JSX.Element {
  const [raw, setRaw] = useState(() => csv(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    const typed = parseCsv(raw, numbers);
    if (!(typed.ok && sameList(typed.list, value))) setRaw(csv(value));
  }
  const parsed = parseCsv(raw, numbers);
  const shownError = parsed.ok ? error : `“${parsed.bad}” isn't a number. Fix it to save these values.`;
  // Tell the editor while this field holds text it won't save, so Publish waits; a field that goes away is valid again.
  const report = useRef(onValidity);
  report.current = onValidity;
  useEffect(() => report.current(parsed.ok), [parsed.ok]);
  useEffect(() => () => report.current(true), []);
  return (
    <Field
      label={label}
      value={raw}
      help={help}
      error={shownError}
      onChange={(v) => {
        setRaw(v);
        const next = parseCsv(v, numbers);
        if (next.ok) onChange(next.list);
      }}
    />
  );
}

function errorsOf(json: Record<string, unknown>): Record<string, string> {
  const e = json.errors;
  return typeof e === "object" && e !== null ? Object.fromEntries(Object.entries(e).filter((x): x is [string, string] => typeof x[1] === "string")) : {};
}

/** The profile editor: one card per section of the page, saved as a draft as you type, published on a click. */
export function ProfileEditor({ identity: initialIdentity, page, supporters, api, preview, onDraftChange, onFocusSection }: EditorProps): React.JSX.Element {
  const [draft, setDraftState] = useState<Draft>(() => ({ ...(page.draft ?? page.published ?? {}) }));
  const [stash, setStash] = useState<Partial<Record<OptionalSection, unknown>>>({});
  const [identity, setIdentityState] = useState<EditorIdentity>(initialIdentity);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Saved>("idle");
  const [message, setMessage] = useState(page.version === 0 ? "Not saved yet" : "Saved");
  const [unpublished, setUnpublished] = useState(page.unpublished);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [hidden, setHidden] = useState<Record<string, boolean>>(() => Object.fromEntries(supporters.map((s) => [s.id, s.noteHidden])));
  const [open, setOpen] = useState<Record<string, Set<number>>>({});
  const [template, setTemplate] = useState<TemplateId | null>(null);
  // A field's error shows once the owner has changed it, or for every field after a Publish attempt.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  // Fields whose text can't be saved as typed (a word in a number list). Publishing waits until there are none.
  // The ref is the live answer, set the moment a field reports; publish() reads it after its awaited save, when the
  // `invalid` its closure captured may be stale. The state copy drives the button and the status line.
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const invalidNow = useRef<ReadonlySet<string>>(invalid);
  const markValid = (path: string, valid: boolean): void => {
    const set = invalidNow.current;
    if (valid === !set.has(path)) return;
    const next = new Set(set);
    if (valid) next.delete(path);
    else next.add(path);
    invalidNow.current = next;
    setInvalid(next);
  };
  const touch = (path: string): void => setTouched((t) => (t.has(path) ? t : new Set(t).add(path)));
  const shown = (key: string): string | undefined => {
    if (!errors[key]) return undefined;
    if (showAll || ["title", "firstName", "lastName", "handle"].includes(key)) return errors[key];
    return [...touched].some((t) => t === key || key.startsWith(`${t}.`) || t.startsWith(`${key}.`)) ? errors[key] : undefined;
  };
  const hints = template ? (templateById(template)?.hints ?? {}) : {};
  const version = useRef(page.version);
  const draftDirty = useRef(false);
  const identityDirty = useRef(false);
  const latest = useRef(draft);
  latest.current = draft;
  const latestIdentity = useRef(identity);
  latestIdentity.current = identity;
  // Each kind of save waits for the one before it, so a newer save always carries the version the last one returned.
  const draftQueue = useRef<Promise<unknown>>(Promise.resolve());
  const identityQueue = useRef<Promise<unknown>>(Promise.resolve());
  const noteQueues = useRef<Record<string, Promise<unknown>>>({});
  const noteSaved = useRef<Record<string, boolean>>(Object.fromEntries(supporters.map((s) => [s.id, s.noteHidden])));
  const noteWanted = useRef<Record<string, boolean>>({});

  const setDraft = (next: Draft): void => {
    draftDirty.current = true;
    setDraftState(next);
  };
  const setField = (path: string, value: unknown): void => setDraft(setPath(draft, path, value));
  const setIdentity = (next: EditorIdentity): void => {
    identityDirty.current = true;
    setIdentityState(next);
  };

  useEffect(() => {
    onDraftChange?.(draft, identity);
  }, [draft, identity, onDraftChange]);

  const saveDraftNow = useCallback(async (): Promise<boolean> => {
    if (!draftDirty.current) return true;
    draftDirty.current = false;
    setSaved("saving");
    setMessage("Saving");
    const { status, json } = await send(api, { intent: "save", version: version.current, document: latest.current });
    if (status === 200 && typeof json.version === "number") {
      version.current = json.version;
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => ["firstName", "lastName", "title", "handle"].includes(k))));
      setSaved("saved");
      setMessage("Saved");
      setUnpublished(true);
      return true;
    }
    // The server still has an older draft than the screen: stay dirty, so Publish saves again before publishing.
    draftDirty.current = true;
    setSaved("failed");
    if (status === 422) {
      const e = errorsOf(json);
      const count = Object.keys(e).length;
      setErrors((old) => ({ ...Object.fromEntries(Object.entries(old).filter(([k]) => ["firstName", "lastName", "title", "handle"].includes(k))), ...e }));
      setSaved("incomplete");
      setMessage(`Draft not saved yet: ${count === 1 ? "1 field is" : `${count} fields are`} still empty or need a change.`);
    } else if (status === 409) setMessage("This page was changed in another tab. Reload to see the latest.");
    else if (status === 401) setMessage("You were signed out. Log in again to save.");
    else setMessage("Not saved: the connection failed. It will try again on your next change.");
    return false;
  }, [api]);
  const saveDraft = useCallback((): Promise<boolean> => enqueue(draftQueue, saveDraftNow), [saveDraftNow]);

  const saveIdentityNow = useCallback(async (): Promise<void> => {
    if (!identityDirty.current) return;
    identityDirty.current = false;
    const sent = latestIdentity.current;
    const { status, json } = await send(api, { intent: "identity", title: sent.title || null, firstName: sent.firstName ?? "", lastName: sent.lastName ?? "", handle: sent.handle });
    if (status === 200) {
      setErrors((e) => { const { firstName: _f, lastName: _l, title: _t, handle: _h, ...rest } = e; return rest; });
      if (typeof json.handle === "string" && json.handle !== sent.handle) setIdentityState((i) => (i.handle === sent.handle ? { ...i, handle: str(json.handle) } : i));
      return;
    }
    // Not saved: keep it dirty so the next change, or the next timer, sends the names again.
    identityDirty.current = true;
    if (status === 422) setErrors((e) => ({ ...e, ...errorsOf(json) }));
    else {
      setSaved("failed");
      setMessage(status === 401 ? "You were signed out. Log in again to save." : "Not saved: the connection failed. It will try again on your next change.");
    }
  }, [api]);
  const saveIdentity = useCallback((): Promise<void> => enqueue(identityQueue, saveIdentityNow), [saveIdentityNow]);

  useEffect(() => {
    if (!draftDirty.current) return;
    const t = setTimeout(() => void saveDraft(), 1500);
    return () => clearTimeout(t);
  }, [draft, saveDraft]);

  useEffect(() => {
    if (!identityDirty.current) return;
    const t = setTimeout(() => void saveIdentity(), 1500);
    return () => clearTimeout(t);
  }, [identity, saveIdentity]);

  async function publish(): Promise<void> {
    setShowAll(true);
    // Publish copies the stored draft, so it goes only once the screen and the stored draft match: every field valid
    // and nothing edited since the last save. An edit made while a save was out (an invalid list then corrected, say)
    // leaves the draft dirty, so it is saved too; an invalid field stops here. No await between the last check and
    // the publish request below, so nothing can slip in after it.
    do {
      if (invalidNow.current.size > 0) return;
      if (!(await saveDraft())) return;
    } while (draftDirty.current || invalidNow.current.size > 0);
    setMessage("Publishing");
    const { status, json } = await send(api, { intent: "publish", version: version.current });
    if (status === 200 && typeof json.version === "number") {
      version.current = json.version;
      setUnpublished(false);
      setMessage("Published. Your page shows these changes now.");
    } else setMessage(str(json.detail) || "Not published. Try again.");
  }

  async function discard(): Promise<void> {
    const { status, json } = await send(api, { intent: "discard", version: version.current });
    if (status === 200) window.location.reload();
    else setMessage(str(json.detail) || "Could not discard the changes.");
  }

  /** One request per note at a time, each sending the latest choice, so a slow older request can't land last. */
  function toggleNote(id: string, value: boolean): Promise<void> {
    setHidden((h) => ({ ...h, [id]: value }));
    noteWanted.current[id] = value;
    const queue = { current: noteQueues.current[id] ?? Promise.resolve() };
    const done = enqueue(queue, async () => {
      const want = noteWanted.current[id];
      if (want === undefined || want === noteSaved.current[id]) return;
      const { status } = await send(api, { intent: "note", id, hidden: want });
      if (status === 200) noteSaved.current[id] = want;
      else if (noteWanted.current[id] === want) {
        const saved = noteSaved.current[id] ?? false;
        noteWanted.current[id] = saved;
        setHidden((h) => ({ ...h, [id]: saved }));
      }
    });
    noteQueues.current[id] = queue.current;
    return done;
  }

  const openSet = (key: string): Set<number> => open[key] ?? new Set();
  const toggleOpen = (key: string, i: number): void =>
    setOpen((o) => {
      const next = new Set(o[key] ?? []);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return { ...o, [key]: next };
    });

  const f = (path: string, label: string, opts: Omit<React.ComponentProps<typeof Field>, "label" | "value" | "onChange"> = {}): React.JSX.Element => (
    <Field label={label} value={str(getPath(draft, path))} onChange={(v) => { touch(path); setField(path, opts.kind === "number" ? toNumber(v) : v); }} error={shown(path)} {...opts} placeholder={opts.placeholder ?? hints[path]} />
  );
  const fcsv = (path: string, label: string, help: string, numbers = false): React.JSX.Element => (
    <CsvField label={label} help={help} error={shown(path)} value={getPath(draft, path)} numbers={numbers} onChange={(parts) => { touch(path); setField(path, parts); }} onValidity={(valid) => markValid(path, valid)} />
  );
  const listOf = (path: string, opts: { min?: number; max: number; addLabel: string; blank: unknown; title: (it: Record<string, unknown>) => string; icon?: boolean; render: (p: string) => React.ReactNode }): React.JSX.Element => (
    <>
      <ItemList
        items={list(getPath(draft, path))}
        min={opts.min}
        max={opts.max}
        addLabel={opts.addLabel}
        title={opts.title}
        icon={opts.icon ? (it) => iconSrc(it.source ?? it.icon) : undefined}
        open={openSet(path)}
        onToggle={(i) => toggleOpen(path, i)}
        onAdd={() => { touch(path); setDraft(addItem(draft, path, opts.blank)); }}
        onMove={(i, by) => { touch(path); setDraft(moveItem(draft, path, i, by)); }}
        onRemove={(i) => { touch(path); setDraft(removeItem(draft, path, i)); }}
        render={(_, i) => opts.render(`${path}.${i}`)}
      />
      {shown(path) && <p className="f__error">{shown(path)}</p>}
    </>
  );

  const section = (key: string, name: string, help: string, target: string, body: React.ReactNode, optional?: OptionalSection): React.JSX.Element => {
    const on = !optional || draft[optional] !== undefined;
    return (
      <section className={`sec${on ? "" : " is-off"}`} id={`sec-${key}`} aria-labelledby={`h-${key}`} onFocus={() => onFocusSection?.(target)}>
        <div className="sec__head">
          <div><h2 id={`h-${key}`}>{name}</h2><p>{help}</p></div>
          {optional ? (
            <Switch label="On page" checked={on} onChange={(v) => { const r = toggleSection(draft, stash, optional, v); setStash(r.stash); setDraft(r.draft); }} />
          ) : (
            <span className="sec__badge">{key === "supporters" ? "Read only" : "Required"}</span>
          )}
        </div>
        {on && <div className="sec__body">{body}</div>}
      </section>
    );
  };

  const idf = (key: "firstName" | "lastName", label: string, max: number, help?: string): React.JSX.Element => (
    <Field label={label} max={max} help={help} value={identity[key] ?? ""} error={errors[key]} onChange={(v) => setIdentity({ ...identity, [key]: v })} />
  );

  return (
    <div className="shell">
      <aside className="panel" aria-label="Your page's fields">
        <div className="panel__bar">
          <span className={`save save--${invalid.size > 0 ? "incomplete" : saved}`} role="status">{invalid.size > 0 ? "Not saved: fix the field marked in red to save and publish." : message}</span>
          {confirmDiscard ? (
            <span className="confirm-inline">
              Discard changes since you last published?
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => void discard()}>Discard changes</button>
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
            </span>
          ) : (
            <>
              {page.published !== null && unpublished && <button type="button" className="btn btn--quiet btn--sm" onClick={() => setConfirmDiscard(true)}>Discard changes</button>}
              <button type="button" className="btn btn--primary btn--sm" disabled={!unpublished || saved === "saving" || invalid.size > 0} onClick={() => void publish()}>Publish changes</button>
            </>
          )}
        </div>
        <form className="form-sections" onSubmit={(e) => e.preventDefault()} noValidate>
          {page.version === 0 && isEmptyDraft(draft) && (
            <section className="sec templates" aria-labelledby="h-templates">
              <div className="sec__head"><div><h2 id="h-templates">Start from a template</h2><p>Switches on the sections your role usually fills. You write every word.</p></div></div>
              <div className="sec__body templates__row">
                {PROFILE_TEMPLATES.map((t) => (
                  <button key={t.id} type="button" className="btn btn--quiet" onClick={() => { setTemplate(t.id); setDraft(applyTemplate(draft, t.id)); }}>{t.label}</button>
                ))}
              </div>
            </section>
          )}
          {section("basics", "About you", "The top of your page.", "top", <>
            <div className="row-name">
              <Field label="Title" kind="select" options={TITLES} help="Optional." value={identity.title ?? ""} error={errors.title} onChange={(v) => setIdentity({ ...identity, title: v || null })} />
              {idf("firstName", "First name", 20, "Used alone in headings.")}
              {idf("lastName", "Last name", 24)}
            </div>
            {f("role", "Role", { max: 40, placeholder: "Data scientist" })}
            <Field label="Page link" prefix="buymeagpu.com/" value={identity.handle} error={errors.handle} help="Letters, numbers, - and _. Your old link keeps working for 90 days after a change." onChange={(v) => setIdentity({ ...identity, handle: v })} />
            {f("lead", "What you work on, and on what today", { kind: "area", max: 200, help: "One or two sentences. The page adds where the money goes." })}
            {f("pronoun", "Pronoun in lines about you", { kind: "select", options: PRONOUNS })}
          </>)}

          {section("links", "Linked accounts", "The first three show beside your goal.", "papers", listOf("links", {
            max: 6, addLabel: "Link an account", blank: { source: "github", label: "" }, title: (l) => str(l.label), icon: true,
            render: (p) => <>
              <div className="row2">{f(`${p}.source`, "Service", { kind: "select", options: SOURCES })}{f(`${p}.label`, "Shown as", { max: 24 })}</div>
              {f(`${p}.url`, "Link", { placeholder: "https://", help: "Optional. Only the service's own site." })}
            </>,
          }))}

          {section("projects", "Projects", "Your work in one window. The first item opens beside the list.", "work", <>
            {f("projects.title", "Heading", { max: 52, placeholder: "From your top two sources" })}
            {f("projects.intro", "Line under the heading", { kind: "area", max: 170, rows: 2 })}
            <p className="group-label">Items <small>6 to 9</small></p>
            {listOf("projects.items", {
              min: 6, max: 9, addLabel: "Add a project", blank: { source: "github", title: "", detail: "", metric: "" }, title: (it) => str(it.title), icon: true,
              render: (p) => <>
                <div className="row2">{f(`${p}.source`, "Where it lives", { kind: "select", options: SOURCES })}{f(`${p}.metric`, "Count", { max: 10, placeholder: "412 ★" })}</div>
                {f(`${p}.title`, "Name", { max: 36 })}
                {f(`${p}.detail`, "Detail", { max: 44 })}
                {f(`${p}.url`, "Link", { placeholder: "https://", help: "Optional." })}
              </>,
            })}
            <p className="group-label">The open item <small>a model card, a repository, a competition</small></p>
            <div className="row2">{f("projects.featured.source", "Where it lives", { kind: "select", options: SOURCES })}{f("projects.featured.title", "Name", { max: 40 })}</div>
            {fcsv("projects.featured.path", "Path before the name", "Separate parts with commas.")}
            {fcsv("projects.featured.tags", "Tags", "Up to four, separated by commas.")}
            {f("projects.featured.text", "One line about it", { kind: "area", max: 160, rows: 2 })}
            <p className="group-label">Figures <small>up to three</small></p>
            {listOf("projects.featured.stats", { max: 3, addLabel: "Add a figure", blank: { value: "", label: "" }, title: (s) => `${str(s.value)} ${str(s.label)}`.trim(),
              render: (p) => <div className="row2">{f(`${p}.value`, "Figure", { max: 10 })}{f(`${p}.label`, "Label", { max: 28 })}</div> })}
            <p className="group-label">Results table <small>up to six rows</small></p>
            <div className="row2">{f("projects.featured.table.columns.0", "First column", { max: 32 })}{f("projects.featured.table.columns.1", "Value column", { max: 32 })}</div>
            {listOf("projects.featured.table.rows", { max: 6, addLabel: "Add a row", blank: { label: "", value: "" }, title: (r) => `${str(r.label)}  ${str(r.value)}`.trim(),
              render: (p) => <div className="row3">{f(`${p}.label`, "Row", { max: 32 })}{f(`${p}.value`, "Value", { max: 16 })}{f(`${p}.bar`, "Bar, 0 to 100", { kind: "number" })}</div> })}
          </>, "projects")}

          {section("compare", "Today against the card", "Set very large on the page.", "statement", <>
            <div className="row2">{f("compare.heading", "Heading", { max: 28, placeholder: "From 8 GB to 24 GB" })}{f("compare.todayGb", "Memory today, GB", { kind: "number" })}</div>
            <div className="row2">{f("compare.today.label", "What you use today", { max: 32 })}{f("compare.today.value", "What it can do", { max: 44 })}</div>
            <div className="row2">{f("compare.funded.label", "With the card", { max: 32 })}{f("compare.funded.value", "What it can do", { max: 44 })}</div>
          </>, "compare")}

          {section("plan", "Plan for the card", "Three jobs. They become the diagram.", "plan", <>
            {f("plan.intro", "Line under the heading", { kind: "area", max: 110, rows: 2 })}
            {listOf("plan.jobs", { min: 3, max: 3, addLabel: "Add a job", blank: { title: "", detail: "", lane: "", meta: "", icon: "pytorch" }, title: (j) => str(j.title), icon: true,
              render: (p) => <>
                {f(`${p}.title`, "Job", { max: 40 })}
                {f(`${p}.detail`, "Detail", { max: 80 })}
                <div className="row3">{f(`${p}.lane`, "Diagram label", { max: 11 })}{f(`${p}.meta`, "Small text", { max: 12 })}{f(`${p}.icon`, "Icon", { kind: "select", options: ICONS })}</div>
              </> })}
            <div className="row2">{f("plan.output.label", "Where results go", { max: 10, placeholder: "Hub" })}{f("plan.output.icon", "Its icon", { kind: "select", options: [["", "Hugging Face"], ...ICONS] })}</div>
          </>, "plan")}

          {section("writing", "Papers, notebooks, talks", "Up to three, with one chart from a tracker.", "papers", <>
            {f("writing.title", "Heading", { max: 40, placeholder: "Your papers and accounts" })}
            {listOf("writing.items", { max: 3, addLabel: "Add a paper or notebook", blank: { source: "arxiv", title: "", kind: "", detail: "" }, title: (it) => str(it.title), icon: true,
              render: (p) => <>
                <div className="row2">{f(`${p}.source`, "Where it lives", { kind: "select", options: SOURCES })}{f(`${p}.kind`, "Kind or year", { max: 12 })}</div>
                {f(`${p}.title`, "Title", { max: 38 })}
                {f(`${p}.detail`, "Detail", { max: 60 })}
                {f(`${p}.url`, "Link", { placeholder: "https://", help: "Optional." })}
              </> })}
            <Switch label="Show a chart" checked={getPath(draft, "writing.chart") !== undefined} onChange={(on) => setField("writing.chart", on ? { source: "wandb", repo: "", title: "", series: [{ label: "", values: [0, 1] }] } : undefined)} />
            {getPath(draft, "writing.chart") !== undefined && <>
              <div className="row2">{f("writing.chart.source", "Tracker", { kind: "select", options: SOURCES })}{f("writing.chart.repo", "Project", { max: 60 })}</div>
              {f("writing.chart.title", "Chart title", { max: 44 })}
              <div className="row2">{f("writing.chart.from", "First point", { max: 12 })}{f("writing.chart.to", "Last point", { max: 12 })}</div>
              <div className="row2">{f("writing.chart.min", "Lowest value", { kind: "number" })}{f("writing.chart.max", "Highest value", { kind: "number" })}</div>
              {listOf("writing.chart.series", { min: 1, max: 6, addLabel: "Add a line", blank: { label: "", values: [0, 1] }, title: (s) => str(s.label),
                render: (p) => <>{f(`${p}.label`, "Line", { max: 22 })}{fcsv(`${p}.values`, "Values", "Numbers separated by commas, oldest first.", true)}</> })}
            </>}
          </>, "writing")}

          {section("supporters", "Supporters", "Your latest chip-ins. Supporters write their own notes.", "top", supporters.length === 0 ? (
            <p className="lockline">No chip-ins yet.</p>
          ) : (
            <ul className="notes">
              {supporters.map((s) => (
                <li key={s.id}>
                  <div><b>{s.name ?? "Anonymous"}</b><small>{s.note ?? "No note"}</small></div>
                  <span className="mono">${(s.amountCents / 100).toLocaleString("en-US")}</span>
                  {s.note && <Switch label="Hide note" checked={hidden[s.id] ?? false} onChange={(v) => void toggleNote(s.id, v)} />}
                </li>
              ))}
            </ul>
          ))}
        </form>
      </aside>
      {preview}
    </div>
  );
}

export { BLANK_SECTIONS };
