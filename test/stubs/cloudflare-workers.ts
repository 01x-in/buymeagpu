/** Stand-in for the Workers-only `cloudflare:workers` module in Vitest (Node). Loaders are not run in these tests. */
export const env: Record<string, unknown> = {};
