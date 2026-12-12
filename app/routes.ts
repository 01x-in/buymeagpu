import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("catalog", "routes/catalog.tsx"),
  route("start", "routes/start.tsx"),
  route("dashboard", "routes/dashboard.tsx"),
  route("dashboard/stripe/:step", "routes/dashboard.stripe.ts"),
  route("dashboard/page", "routes/dashboard.page.tsx"),
  route("dashboard/page/api", "routes/dashboard.page.api.ts"),
  route("dashboard/page/preview", "routes/dashboard.page.preview.tsx"),
  route("api/stripe/webhook", "routes/api.stripe.webhook.ts"),
  route("healthz", "routes/healthz.ts"),
  route("badge/:file", "routes/badge.ts"),
  route("og/:file", "routes/og.tsx"),
  // Public goal pages: keep these last, every reserved handle above them.
  route(":handle", "routes/goal.tsx"),
  route(":handle/thanks", "routes/goal-thanks.tsx"),
] satisfies RouteConfig;
