import { useState } from "react";
import { AuthDialog } from "./auth-dialog";
import { ChipSymbol } from "./chip-icon";
import { SiteNav } from "./site-nav";

/** Opens the sign-in dialog: "" for plain log in, a handle for "Sign up to claim it". */
export type OpenAuth = (handle: string) => void;

type PageShellProps = {
  children: React.ReactNode | ((openAuth: OpenAuth) => React.ReactNode);
};

/** Nav, sign-in dialog and footer for every page but the landing page. */
export function PageShell({ children }: PageShellProps): React.JSX.Element {
  const [authClaim, setAuthClaim] = useState<string | null>(null);

  return (
    <>
      <ChipSymbol />
      <a className="skip" href="#main">Skip to content</a>
      <div className="wrap">
        <SiteNav linkBase="/" onLogIn={() => setAuthClaim("")} />
        <main id="main">{typeof children === "function" ? children(setAuthClaim) : children}</main>
        <footer>
          <span>© 2026 Buy me a GPU · Product names are trademarks of their owners.</span>
          <nav aria-label="Footer"><a href="/#how">How it works</a><a href="/catalog">Catalog</a><a href="/#faq">FAQ</a></nav>
        </footer>
      </div>
      <AuthDialog claim={authClaim} onClose={() => setAuthClaim(null)} />
    </>
  );
}
