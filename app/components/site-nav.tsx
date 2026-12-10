import { ChipIcon } from "./chip-icon";

type SiteNavProps = {
  /** "" on the landing page (in-page anchors), "/" elsewhere. */
  linkBase: "" | "/";
  onLogIn: () => void;
};

export function SiteNav({ linkBase, onLogIn }: SiteNavProps): React.JSX.Element {
  return (
    <nav className="top" aria-label="Main">
      <a href={linkBase === "" ? "#top" : "/"} className="logo" id="top"><ChipIcon size={34} />Buy me a GPU</a>
      <div className="links">
        <a href={`${linkBase}#how`}>How it works</a>
        <a href="/catalog">Catalog</a>
        <a href={`${linkBase}#faq`}>FAQ</a>
      </div>
      <div className="navr">
        {/* People search arrives with goal pages; the field is in place for the design. */}
        <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <label htmlFor="q" className="sr">Search people</label>
          <input id="q" type="search" placeholder="Search people" autoComplete="off" />
        </form>
        <button className="user" type="button" aria-haspopup="dialog" aria-label="Log in or sign up" onClick={onLogIn}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0b0b0b" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6" />
          </svg>
        </button>
      </div>
    </nav>
  );
}
