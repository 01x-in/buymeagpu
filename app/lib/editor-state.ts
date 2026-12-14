/**
 * The profile editor's working copy: plain JSON edited by dotted paths ("projects.items.0.title"). It may be
 * incomplete while the owner types; the server checks it with the profile document schema on every save.
 */
export type Draft = { [key: string]: unknown };

export type OptionalSection = "projects" | "compare" | "plan" | "writing";

const isIndex = (key: string): boolean => /^\d+$/.test(key);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getPath(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const key of path.split(".")) {
    if (Array.isArray(node) && isIndex(key)) node = node[Number(key)];
    else if (isRecord(node)) node = node[key];
    else return undefined;
  }
  return node;
}

/**
 * A copy of `node` with `value` at the path; an empty string, or an empty list unless `keepEmpty`, on an object key
 * removes it. Lists the schema requires but lets be empty (a table's rows, writing items) keep `[]` when emptied.
 */
function setIn(node: unknown, keys: string[], value: unknown, keepEmpty = false): unknown {
  const [key, ...rest] = keys;
  if (key === undefined) return value;
  if (isIndex(key)) {
    const list = Array.isArray(node) ? [...node] : [];
    list[Number(key)] = setIn(list[Number(key)], rest, value, keepEmpty);
    return list;
  }
  const obj: Record<string, unknown> = isRecord(node) ? { ...node } : {};
  const next = setIn(obj[key], rest, value, keepEmpty);
  if (rest.length === 0 && (next === "" || next === undefined || (!keepEmpty && Array.isArray(next) && next.length === 0))) delete obj[key];
  else obj[key] = next;
  return obj;
}

export function setPath(root: Draft, path: string, value: unknown, keepEmpty = false): Draft {
  const next = setIn(root, path.split("."), value, keepEmpty);
  return isRecord(next) ? next : {};
}

function listAt(root: Draft, path: string): unknown[] {
  const list = getPath(root, path);
  return Array.isArray(list) ? list : [];
}

export function addItem(root: Draft, path: string, blank: unknown): Draft {
  return setPath(root, path, [...listAt(root, path), structuredClone(blank)]);
}

export function moveItem(root: Draft, path: string, index: number, by: -1 | 1): Draft {
  const list = [...listAt(root, path)];
  const to = index + by;
  if (to < 0 || to >= list.length) return root;
  [list[index], list[to]] = [list[to], list[index]];
  return setPath(root, path, list);
}

export function removeItem(root: Draft, path: string, index: number): Draft {
  // Removing the last item leaves an empty list, not a missing one: required lists may have no items.
  return setPath(root, path, listAt(root, path).filter((_, i) => i !== index), true);
}

const blankJob = (n: number): Record<string, string> => ({ title: "", detail: "", lane: "", meta: "", icon: n === 1 ? "pytorch" : n === 2 ? "wandb" : "hugging-face" });

/** The shape each optional section starts with, sized to what the schema asks (six projects, three jobs). */
export const BLANK_SECTIONS: Record<OptionalSection, Record<string, unknown>> = {
  projects: {
    intro: "",
    items: Array.from({ length: 6 }, () => ({ source: "github", title: "", detail: "", metric: "" })),
    featured: { source: "github", title: "", table: { columns: ["", ""], rows: [] } },
  },
  compare: { today: { label: "", value: "" }, funded: { label: "", value: "" } },
  plan: { intro: "", jobs: [blankJob(1), blankJob(2), blankJob(3)] },
  writing: { items: [] },
};

/** Switches an optional section on (its last content, else blank) or off (its content kept for later). */
export function toggleSection(
  root: Draft,
  stash: Partial<Record<OptionalSection, unknown>>,
  section: OptionalSection,
  on: boolean,
): { draft: Draft; stash: Partial<Record<OptionalSection, unknown>> } {
  if (on) {
    const restored = stash[section] ?? structuredClone(BLANK_SECTIONS[section]);
    return { draft: { ...root, [section]: restored }, stash: { ...stash, [section]: undefined } };
  }
  const { [section]: kept, ...rest } = root;
  return { draft: rest, stash: { ...stash, [section]: kept } };
}
