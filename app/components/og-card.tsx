import { fundedPercent } from "~/lib/badge";
import { formatUsd } from "~/lib/goal";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

type OgCardProps = { handle: string; gpuName: string; raisedCents: number; targetCents: number };

/**
 * The share image for a goal page. Rendered to PNG by Satori, which supports flexbox and inline styles only:
 * every element with more than one child sets display: flex.
 */
export function OgCard({ handle, gpuName, raisedCents, targetCents }: OgCardProps): React.JSX.Element {
  const pct = fundedPercent(raisedCents, targetCents);
  return (
    <div style={{ width: OG_WIDTH, height: OG_HEIGHT, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#ffffff", fontFamily: "Outfit", color: "#0b0b0b" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700 }}>
        <svg width="56" height="56" viewBox="0 0 40 40">
          <rect x="3" y="9" width="34" height="20" rx="4" fill="#0b0b0b" />
          <circle cx="14" cy="19" r="6" fill="#76b900" />
          <circle cx="14" cy="19" r="2" fill="#0b0b0b" />
          <circle cx="27" cy="19" r="6" fill="#76b900" />
          <circle cx="27" cy="19" r="2" fill="#0b0b0b" />
          <rect x="10" y="29" width="20" height="4" rx="1" fill="#76b900" />
        </svg>
        <span>Buy me a GPU</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3 }}>{`Help ${handle} buy a ${gpuName}`}</div>
        <div style={{ display: "flex", height: 28, borderRadius: 14, background: "#e3f0c8", overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: 28, background: "#76b900" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, fontWeight: 500 }}>
          <span>{`${formatUsd(raisedCents)} of ${formatUsd(targetCents)}`}</span>
          <span>{`${pct}% funded`}</span>
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 30, color: "#4d7a00", fontWeight: 600 }}>{`buymeagpu.com/${handle}`}</div>
    </div>
  );
}
