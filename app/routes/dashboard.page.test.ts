import { describe, expect, it } from "vitest";
import { editorGate, isSameOrigin, toResponse } from "./dashboard.page";

describe("editorGate", () => {
  it("sends a signed-out visitor to the dashboard, where the sign-in dialog is", () => {
    expect(editorGate(null, null)).toEqual({ redirect: "/dashboard" });
  });

  it("sends an owner without a page link to claim one", () => {
    expect(editorGate({ id: "user_1" }, null)).toEqual({ redirect: "/start" });
  });

  it("lets an owner with a page link in", () => {
    expect(editorGate({ id: "user_1" }, { handle: "tina", title: null, firstName: null, lastName: null })).toEqual({ ok: true });
  });
});

describe("isSameOrigin", () => {
  const post = (headers: Record<string, string>): Request => new Request("https://buymeagpu.com/dashboard/page", { method: "POST", headers });

  it("accepts a request from this site", () => {
    expect(isSameOrigin(post({ origin: "https://buymeagpu.com", "content-type": "application/json" }))).toBe(true);
  });

  it("refuses a request from another site, or one that is not JSON", () => {
    expect(isSameOrigin(post({ origin: "https://evil.example", "content-type": "application/json" }))).toBe(false);
    expect(isSameOrigin(post({ origin: "https://buymeagpu.com", "content-type": "text/plain" }))).toBe(false);
    expect(isSameOrigin(post({ "content-type": "application/json" }))).toBe(false);
  });
});

describe("toResponse", () => {
  it("answers success as JSON", async () => {
    const res = toResponse({ status: 200, body: { version: 2 } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({ version: 2 });
  });

  it("answers a problem as RFC 7807", async () => {
    const res = toResponse({ status: 409, body: { type: "about:blank", title: "Changed in another tab", status: 409, detail: "Reload.", version: 3 } });
    expect(res.status).toBe(409);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toMatchObject({ title: "Changed in another tab", version: 3 });
  });

  it("never lets a browser cache an answer about a private draft", () => {
    expect(toResponse({ status: 200, body: {} }).headers.get("cache-control")).toBe("no-store");
  });
});
