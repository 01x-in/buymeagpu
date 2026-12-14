import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useMatches, useRouteError } from "react-router";

import { KIT_HTML_ATTRIBUTES, type PageStyles, stylesOf } from "~/components/profile/kit";
import type { Route } from "./+types/root";
// Linked rather than imported: pages built with the design kit (a route handle of { styles: "kit" }) load the
// kit's stylesheets instead, since app.css styles the same elements (h1, footer, .wrap) differently, and the
// profile editor ({ styles: "own" }) links only its own.
import appCss from "./app.css?url";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }): React.JSX.Element {
  const matches = useMatches();
  const error = useRouteError();
  // An error page always uses app.css: the error boundary below is built with its classes.
  const styles: PageStyles = error ? "app" : (matches.map((m) => stylesOf(m.handle)).find((s) => s !== "app") ?? "app");
  const kit = styles === "kit";
  return (
    <html lang="en" {...(kit ? KIT_HTML_ATTRIBUTES : {})}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#ffffff" />
        {styles === "app" && <link rel="stylesheet" href={appCss} />}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App(): React.JSX.Element {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps): React.JSX.Element {
  let title = "Something went wrong";
  let detail = "Please try again in a moment.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? "Page not found" : "Something went wrong";
    detail = error.status === 404 ? "There is no page at this address." : error.statusText || detail;
  } else if (import.meta.env.DEV && error instanceof Error) {
    detail = error.message;
    stack = error.stack;
  }

  return (
    <main className="wrap final">
      <h2>{title}</h2>
      <p>{detail}</p>
      <a className="pill" href="/">Go to the home page</a>
      {stack && (
        <pre style={{ textAlign: "left", overflowX: "auto", marginTop: 32 }}>
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
