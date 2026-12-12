import { describe, expect, it } from "vitest";
import {
  badgeSnippet,
  cleanHandle,
  coversLabel,
  customAmount,
  formatUsd,
  validateHandle,
} from "./goal";

describe("cleanHandle", () => {
  it("lowercases and keeps letters, digits, - and _", () => {
    expect(cleanHandle("Sam_Okafor-2")).toBe("sam_okafor-2");
  });

  it("drops spaces and other characters", () => {
    expect(cleanHandle("tina tensor!")).toBe("tinatensor");
  });

  it("cuts at 30 characters", () => {
    expect(cleanHandle("a".repeat(40))).toHaveLength(30);
  });
});

describe("validateHandle", () => {
  it("accepts a normal handle", () => {
    expect(validateHandle("tinatensor")).toEqual({ ok: true, handle: "tinatensor" });
  });

  it("rejects an empty handle", () => {
    expect(validateHandle("")).toEqual({ ok: false, reason: "empty" });
  });

  it("rejects handles under 3 characters", () => {
    expect(validateHandle("ab")).toEqual({ ok: false, reason: "too-short" });
  });

  it("rejects reserved paths, whatever the case", () => {
    expect(validateHandle("Dashboard")).toEqual({ ok: false, reason: "reserved" });
    expect(validateHandle("badge")).toEqual({ ok: false, reason: "reserved" });
  });

  it("cleans before checking", () => {
    expect(validateHandle(" Tina! ")).toEqual({ ok: true, handle: "tina" });
  });
});

describe("formatUsd", () => {
  it("shows whole dollars without cents", () => {
    expect(formatUsd(199_900)).toBe("$1,999");
  });

  it("shows cents when there are any", () => {
    expect(formatUsd(2_550)).toBe("$25.50");
  });
});

describe("coversLabel", () => {
  it("gives one decimal under 10%", () => {
    expect(coversLabel(2_500, 199_900)).toBe("$25 covers 1.3% of the card");
  });

  it("drops a trailing .0", () => {
    expect(coversLabel(10_000, 199_900)).toBe("$100 covers 5% of the card");
  });

  it("rounds to a whole number from 10%", () => {
    expect(coversLabel(50_000, 199_900)).toBe("$500 covers 25% of the card");
  });

  it("says the whole card when the amount reaches the price", () => {
    expect(coversLabel(199_900, 199_900)).toBe("$1,999 covers the whole card");
    expect(coversLabel(300_000, 199_900)).toBe("$3,000 covers the whole card");
  });

  it("returns an empty string for zero or a missing price", () => {
    expect(coversLabel(0, 199_900)).toBe("");
    expect(coversLabel(2_500, 0)).toBe("");
  });
});

describe("customAmount", () => {
  it("accepts whole dollars, with spaces around", () => {
    expect(customAmount(" 12 ")).toEqual({ ok: true, dollars: 12 });
  });

  it("refuses decimals instead of dropping the point", () => {
    expect(customAmount("12.50")).toEqual({ ok: false, message: "Use whole dollars, like 12." });
    expect(customAmount("1,250")).toEqual({ ok: false, message: "Use whole dollars, like 12." });
  });

  it("refuses zero and amounts over $10,000", () => {
    expect(customAmount("0")).toEqual({ ok: false, message: "Choose an amount from $1 to $10,000." });
    expect(customAmount("10001")).toEqual({ ok: false, message: "Choose an amount from $1 to $10,000." });
  });

  it("treats an empty field as no custom amount", () => {
    expect(customAmount("")).toEqual({ ok: true, dollars: null });
  });
});

describe("badgeSnippet", () => {
  it("builds the Markdown badge for a handle", () => {
    expect(badgeSnippet("md", "tina")).toBe(
      "[![Buy me a GPU](https://buymeagpu.com/badge/tina.svg)](https://buymeagpu.com/tina)",
    );
  });

  it("builds the HTML badge for a handle", () => {
    expect(badgeSnippet("html", "tina")).toBe(
      '<a href="https://buymeagpu.com/tina"><img src="https://buymeagpu.com/badge/tina.svg" alt="Buy me a GPU"></a>',
    );
  });

  it("falls back to yourname when the handle is empty", () => {
    expect(badgeSnippet("md", "")).toContain("buymeagpu.com/yourname");
  });
});
