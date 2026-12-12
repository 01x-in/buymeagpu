import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("catalog", "routes/catalog.tsx"),
  route("start", "routes/start.tsx"),
  route("dashboard", "routes/dashboard.tsx"),
  route("healthz", "routes/healthz.ts"),
] satisfies RouteConfig;
