import { describe, expect, it } from "vitest";
import { acceptsScrollMessage, PREVIEW_KEY, readPreviewDraft, writePreviewDraft } from "./preview-bridge";

/** A Storage with only what the bridge uses. */
function memoryStorage(): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const identity = { handle: "tina", title: "Dr", firstName: "Tina", lastName: "Tensor" };
const fallback = { role: "Engineer", lead: "Saved lead.", pronoun: "their" as const };

describe("the draft handed to the preview", () => {
  it("round-trips the draft and the names through session storage", () => {
    const store = memoryStorage();
    writePreviewDraft(store, { role: "Researcher", lead: "Typed just now." }, identity);
    const read = readPreviewDraft(store, fallback);
    expect(read.doc).toMatchObject({ role: "Researcher", lead: "Typed just now." });
    expect(read.identity).toEqual(identity);
  });

  it("keeps the saved document while the typed draft does not pass the schema yet", () => {
    const store = memoryStorage();
    writePreviewDraft(store, { role: "Researcher" }, identity);
    expect(readPreviewDraft(store, fallback).doc).toEqual(fallback);
  });

  it("uses the saved document when nothing was typed in this tab", () => {
    expect(readPreviewDraft(memoryStorage(), fallback)).toEqual({ doc: fallback, identity: null });
  });

  it("ignores storage that is not the editor's", () => {
    const store = memoryStorage();
    store.setItem(PREVIEW_KEY, "{not json");
    expect(readPreviewDraft(store, fallback).doc).toEqual(fallback);
    store.setItem(PREVIEW_KEY, JSON.stringify({ draft: {}, identity: { handle: 5 } }));
    expect(readPreviewDraft(store, fallback).identity).toBeNull();
  });
});

describe("scroll messages from the editor", () => {
  const parent = {};
  const ok = { origin: "https://buymeagpu.com", source: parent, data: { type: "bmag-preview-scroll", target: "plan" } };

  it("accepts a message from this site's editor, the frame's parent", () => {
    expect(acceptsScrollMessage(ok, "https://buymeagpu.com", parent)).toBe("plan");
  });

  it("refuses another origin, another window or another shape", () => {
    expect(acceptsScrollMessage({ ...ok, origin: "https://evil.example" }, "https://buymeagpu.com", parent)).toBeNull();
    expect(acceptsScrollMessage({ ...ok, source: {} }, "https://buymeagpu.com", parent)).toBeNull();
    expect(acceptsScrollMessage({ ...ok, data: { type: "other", target: "plan" } }, "https://buymeagpu.com", parent)).toBeNull();
  });

  it("only scrolls to the page's own sections", () => {
    expect(acceptsScrollMessage({ ...ok, data: { type: "bmag-preview-scroll", target: "javascript:alert(1)" } }, "https://buymeagpu.com", parent)).toBeNull();
  });
});
