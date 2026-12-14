import type { ProfileDocument } from "~/lib/profile-document";
import { iconOf, KIT, type ProfilePerson, sourceName } from "./shared";

type Projects = NonNullable<ProfileDocument["projects"]>;
type ProjectsProps = { person: ProfilePerson; projects: Projects; papersNoun: string | null };

function Icon({ source }: { source: Parameters<typeof iconOf>[0] }): React.JSX.Element | null {
  const icon = iconOf(source);
  return icon ? <img src={`${KIT}/icons/${icon.file}`} alt="" /> : null;
}

/** The work in one app window: the list of projects beside the open one (sections-library.md, app-frame). */
export function ProjectsWindow({ person, projects, papersNoun }: ProjectsProps): React.JSX.Element {
  const counts = new Map<Projects["items"][number]["source"], number>();
  for (const item of projects.items) counts.set(item.source, (counts.get(item.source) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([source]) => source);
  const title = projects.title ?? `${person.firstName}'s projects on ${sourceName(top[0] ?? "github")}${top[1] ? ` and ${sourceName(top[1])}` : ""}`;
  const f = projects.featured;
  return (
    <section className="section" id="work" aria-labelledby="work-h">
      <div className="wrap">
        <div className="grid">
          <h2 id="work-h" className="span-5">{title}</h2>
          <div className="span-6 start-7 stack-4">
            <p>{projects.intro}</p>
            {papersNoun && <a className="link" href="#papers">Read {person.firstName}'s {papersNoun}</a>}
          </div>
        </div>
        <div className="ui app fill" role="img" aria-label={`${person.firstName}'s ${projects.items.length} projects from ${top.map(sourceName).join(", ")}, with ${f.title} open`}>
          <div className="app__pane app__pane--list">
            <div className="pj" aria-hidden="true">
              <div className="pj__bar"><b>Projects</b><span>{projects.items.length} linked</span></div>
              <div className="pj__tabs">
                <span className="is-on">All {projects.items.length}</span>
                {top.slice(0, 3).map((s) => <span key={s}>{sourceName(s)} {counts.get(s)}</span>)}
              </div>
              {projects.items.map((item, i) => (
                <div className={`pj__row${i === 0 ? " is-on" : ""}`} key={i}>
                  <Icon source={item.source} />
                  <div><b>{item.title}</b><small>{item.detail}</small></div>
                  <span className="num">{item.metric}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="app__pane app__pane--open">
            <div className="pj mc" aria-hidden="true">
              <div className="mc__crumb">
                <Icon source={f.source} />
                {[sourceName(f.source), ...(f.path ?? [])].join(" / ")} / <b>{f.title}</b>
              </div>
              <h4>{f.title}</h4>
              {f.tags && <div className="mc__tags">{f.tags.map((t, i) => <span key={i}>{t}</span>)}</div>}
              {f.stats && <div className="mc__stats">{f.stats.map((s, i) => <span key={i}><b>{s.value}</b>{s.label}</span>)}</div>}
              {f.text && <p>{f.text}</p>}
              <table>
                <thead><tr><th>{f.table.columns[0]}</th><th /><th>{f.table.columns[1]}</th></tr></thead>
                <tbody>
                  {f.table.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.label}</td>
                      <td>{r.bar !== undefined && <span className="d-bar" style={{ "--v": `${r.bar}%` }}><i /></span>}</td>
                      <td>{r.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
