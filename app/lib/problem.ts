import { z } from "zod";

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
});

export type ProblemDetails = {
  status: number;
  title: string;
  detail: string;
  type?: string;
};

/** An RFC 7807 Problem Details response. */
export function problem({ status, title, detail, type = "about:blank" }: ProblemDetails): Response {
  return new Response(JSON.stringify({ type, title, status, detail }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });
}
