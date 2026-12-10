import { describe, expect, it } from "vitest";
import { problem, problemSchema } from "./problem";

describe("problem", () => {
  it("returns an RFC 7807 response with the right type and status", async () => {
    const res = problem({
      status: 503,
      title: "Database unavailable",
      detail: "The health check could not reach D1.",
      type: "https://buymeagpu.com/problems/db-unavailable",
    });

    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toEqual({
      type: "https://buymeagpu.com/problems/db-unavailable",
      title: "Database unavailable",
      status: 503,
      detail: "The health check could not reach D1.",
    });
  });

  it("uses about:blank when no type is given", async () => {
    const res = problem({ status: 404, title: "Not found", detail: "No such goal." });
    expect(problemSchema.parse(await res.json()).type).toBe("about:blank");
  });
});
