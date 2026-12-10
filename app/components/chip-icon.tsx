/** The two-fan GPU mark, defined once as an SVG symbol and reused by id. */
export function ChipSymbol(): React.JSX.Element {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="chip" viewBox="0 0 40 40">
        <rect x="3" y="9" width="34" height="20" rx="4" fill="#0b0b0b" />
        <circle cx="14" cy="19" r="6" fill="#76b900" />
        <circle cx="14" cy="19" r="2" fill="#0b0b0b" />
        <circle cx="27" cy="19" r="6" fill="#76b900" />
        <circle cx="27" cy="19" r="2" fill="#0b0b0b" />
        <rect x="10" y="29" width="20" height="4" rx="1" fill="#76b900" />
      </symbol>
    </svg>
  );
}

type ChipIconProps = { size: number; style?: React.CSSProperties };

export function ChipIcon({ size, style }: ChipIconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} style={style} aria-hidden="true">
      <use href="#chip" />
    </svg>
  );
}
