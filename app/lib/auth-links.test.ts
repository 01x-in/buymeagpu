import { describe, expect, it } from "vitest";
import { authLinks, isEmail } from "./auth-links";

describe("authLinks", () => {
  it("points GitHub and Google at /start with no handle", () => {
    expect(authLinks("")).toEqual({
      github: "https://buymeagpu.com/start",
      google: "https://buymeagpu.com/start?provider=google",
    });
  });

  it("carries the claimed handle to both providers", () => {
    expect(authLinks("tina")).toEqual({
      github: "https://buymeagpu.com/start?handle=tina",
      google: "https://buymeagpu.com/start?provider=google&handle=tina",
    });
  });
});

describe("isEmail", () => {
  it("accepts a normal address", () => {
    expect(isEmail("name@example.com")).toBe(true);
  });

  it("trims spaces before checking", () => {
    expect(isEmail("  name@example.com ")).toBe(true);
  });

  it("rejects text without an @ or a dot in the domain", () => {
    expect(isEmail("name.example.com")).toBe(false);
    expect(isEmail("name@example")).toBe(false);
    expect(isEmail("")).toBe(false);
  });
});
