import { describe, expect, it } from "vitest";
import { healthResponse } from "./health";

describe("healthResponse", () => {
  it("reports ok and the catalog size when the database answers", async () => {
    const res = await healthResponse(async () => 3);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, gpus: 3 });
  });

  it("returns a 503 problem when the database fails", async () => {
    const res = await healthResponse(async () => {
      throw new Error("D1_ERROR: no such table: gpus");
    });
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    const body = await res.json();
    expect(body).toMatchObject({ status: 503, title: "Database unavailable" });
    expect(JSON.stringify(body)).not.toContain("D1_ERROR");
  });
});
