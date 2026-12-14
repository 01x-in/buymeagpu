import type { ProfileDocument } from "~/lib/profile-document";
import { iconOf, KIT, type ProfilePerson, sourceName } from "./shared";

type Writing = NonNullable<ProfileDocument["writing"]>;
type Chart = NonNullable<Writing["chart"]>;
type Links = NonNullable<ProfileDocument["links"]>;

const LINE_COLOURS = ["#3f6400", "#76b900", "#1f6feb", "#d97706", "#0e7490", "#b42318"];

/** "Stephan's papers and notebooks" -> "papers": the noun the work section's link uses. */
export function writingNoun(writing: Writing): string {
  return writing.title ? (writing.title.replace(/^.*?'s\s+/, "").split(/\s+and\s+|,\s*/)[0] ?? "papers") : "papers";
}

/** Papers, notebooks and talks, the linked accounts, and one chart from a tracker. */
export function WritingSection({ person, writing, links }: { person: ProfilePerson; writing: Writing; links: Links }): React.JSX.Element {
  return (
    <section className="section" id="papers" aria-labelledby="papers-h">
      <div className="wrap">
        <div className="grid">
          <div className="span-5 stack-5">
            <h2 id="papers-h">{writing.title ?? `${person.firstName}'s papers and accounts`}</h2>
            <ul className="rows papers">
              {writing.items.map((item, i) => {
                const icon = iconOf(item.source);
                const title = item.url ? <a href={item.url} rel="nofollow noopener">{item.title}</a> : item.title;
                return (
                  <li key={i}>
                    <span className="rows__name">{icon && <img src={`${KIT}/icons/${icon.file}`} alt={icon.name} />}{title}</span>
                    <span className="rows__value muted">{item.kind}</span>
                    <p>{item.detail}</p>
                  </li>
                );
              })}
            </ul>
            {links.length > 0 && (
              <div className="ic-chip-row" aria-label="Linked accounts">
                {links.map((l, i) => {
                  const icon = iconOf(l.source);
                  const inner = <>{icon && <img className={`ic ic-20 ${icon.shape}`} src={`${KIT}/icons/${icon.file}`} alt="" />}{l.label}</>;
                  return l.url ? (
                    <a className="ic-chip" key={i} href={l.url} rel="me nofollow noopener" aria-label={`${l.label} on ${sourceName(l.source)}`}>{inner}</a>
                  ) : (
                    <span className="ic-chip" key={i}>{inner}</span>
                  );
                })}
              </div>
            )}
          </div>
          {writing.chart && (
            <div className="frame frame--split frame--lit span-6 start-7">
              <TrackerChart chart={writing.chart} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Decimals for a chart's labels, from the gap between its ticks: enough that neighbouring ticks read differently
 * (one digit past the gap's first significant digit), so 0 to 0.001 is not labelled 0, 0, 0, 0. At most six.
 * The gap is taken whichever way round min and max are: a set min above the data still gets a real precision.
 */
export function chartDecimals(min: number, max: number): number {
  const step = Math.abs(max - min) / 3 || Math.abs(max) || 1;
  return Math.min(6, Math.max(0, Math.ceil(-Math.log10(step)) + 1));
}

/** A tracker chart, drawn as a still SVG from the series (no script). */
export function TrackerChart({ chart }: { chart: Chart }): React.JSX.Element {
  const all = chart.series.flatMap((s) => s.values);
  const min = chart.min ?? Math.min(...all);
  const max = chart.max ?? Math.max(...all);
  const x0 = 48;
  const x1 = 510;
  const y0 = 20;
  const y1 = 230;
  const y = (v: number): number => Math.round(y1 - ((v - min) / (max - min || 1)) * (y1 - y0));
  const decimals = chartDecimals(min, max);
  const fmt = (v: number): string => `${+v.toFixed(decimals)}${chart.unit ?? ""}`;
  const ticks = [0, 1, 2, 3].map((i) => max - ((max - min) * i) / 3);
  const last = (values: number[]): number => values[values.length - 1] ?? 0;
  const icon = iconOf(chart.source);
  const points = chart.series[0]?.values.length ?? 2;
  return (
    <div className="ui wb" role="img" aria-label={`${sourceName(chart.source)} chart: ${chart.title}. Last values: ${chart.series.map((s) => `${s.label} ${fmt(last(s.values))}`).join(", ")}`}>
      <div className="wb__bar" aria-hidden="true">{icon && <img src={`${KIT}/icons/${icon.file}`} alt="" />}<span>{chart.repo}</span><b>{chart.title}</b></div>
      <div className="wb__legend" aria-hidden="true">
        {chart.series.map((s, i) => <span key={i} style={{ "--c": LINE_COLOURS[i % LINE_COLOURS.length] }}>{s.label} {fmt(last(s.values))}</span>)}
      </div>
      <svg className="wb__chart" viewBox="0 0 520 280" aria-hidden="true">
        <g className="wb__grid">{ticks.map((t, i) => <line key={i} x1={x0} y1={y(t)} x2={x1} y2={y(t)} />)}</g>
        <g className="wb__axis">
          {ticks.map((t, i) => <text key={i} x={x0 - 8} y={y(t) + 4}>{fmt(t)}</text>)}
          <text x={x0} y={262} textAnchor="start">{chart.from ?? "Run 1"}</text>
          <text x={x1} y={262} textAnchor="end">{chart.to ?? `Run ${points}`}</text>
        </g>
        {chart.series.map((s, i) => (
          <polyline
            key={i}
            style={{ "--c": LINE_COLOURS[i % LINE_COLOURS.length] }}
            points={s.values.map((v, k) => `${Math.round(x0 + ((x1 - x0) * k) / Math.max(1, s.values.length - 1))},${y(v)}`).join(" ")}
          />
        ))}
      </svg>
    </div>
  );
}
