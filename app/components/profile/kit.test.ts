import { describe, expect, it } from "vitest";
import { UI_GLYPHS } from "~/lib/profile-document";
import kitFiles from "./kit-files.json";
import { KIT_STYLESHEETS } from "./kit";
import { KIT_SCRIPTS } from "./profile-page";
import { iconFiles } from "./shared";

// What public/kit really holds, read through Vite so the test needs no file system access.
const served = import.meta.glob("/public/kit/**/*", { query: "?raw", import: "default", eager: true });
const inKit = new Map(Object.entries(served).map(([path, text]) => [path.replace("/public/kit/", ""), String(text)]));
const listed = new Set(kitFiles.files);

describe("public/kit", () => {
  it("holds every listed file, and nothing else", () => {
    expect([...listed].filter((f) => !inKit.has(f))).toEqual([]);
    expect([...inKit.keys()].filter((f) => !listed.has(f))).toEqual([]);
  });

  it("holds every stylesheet the profile routes link", () => {
    expect(KIT_STYLESHEETS.filter((f) => !inKit.has(f))).toEqual([]);
  });

  it("holds every script the profile page loads", () => {
    expect(KIT_SCRIPTS.filter((f) => !inKit.has(f))).toEqual([]);
  });

  it("holds the icon of every service, maker and diagram glyph a profile can name", () => {
    const glyphs = UI_GLYPHS.map((g) => `icons/ui-${g}.svg`);
    expect([...iconFiles(), ...glyphs].filter((f) => !inKit.has(f))).toEqual([]);
  });

  it("holds the effect and the moment the page deals", () => {
    expect(inKit.has("effects/silk-folds/effect.js")).toBe(true);
    expect(inKit.has("moments/letters-assemble/moment.js")).toBe(true);
  });

  it("stays well under a megabyte", () => {
    const bytes = [...inKit.values()].reduce((n, text) => n + new TextEncoder().encode(text).byteLength, 0);
    expect(bytes).toBeLessThan(1024 * 1024);
  });
});
