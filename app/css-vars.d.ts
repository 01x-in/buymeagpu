import "react";

declare module "react" {
  /** CSS custom properties (style={{ "--v": "62%" }}), which the design kit reads. */
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
