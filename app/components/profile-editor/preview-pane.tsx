import { forwardRef, useEffect, useRef, useState } from "react";

const SIZES = { desktop: { width: 1440, height: 900, label: "Desktop" }, phone: { width: 390, height: 844, label: "Phone" } } as const;
type Size = keyof typeof SIZES;

/**
 * The live preview: the real page in an iframe at a real screen's size (1440x900 or 390x844, so its
 * one-screen sections look as they will), scaled down to the stage.
 */
export const PreviewPane = forwardRef<HTMLIFrameElement, { handle: string; src: string }>(function PreviewPane({ handle, src }, frameRef) {
  const [size, setSize] = useState<Size>("desktop");
  const [scale, setScale] = useState(0.5);
  const stage = useRef<HTMLDivElement>(null);
  const { width, height } = SIZES[size];

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = (): void => setScale(Math.min(1, (el.clientWidth - 24) / width, (el.clientHeight - 24) / height));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <section className="preview" aria-label="Live preview">
      <div className="preview__bar">
        <div className="preview__url"><span className="preview__lock" aria-hidden="true" />buymeagpu.com/<b>{handle}</b></div>
        <div className="seg" role="group" aria-label="Preview width">
          {(Object.keys(SIZES) as Size[]).map((s) => (
            <button key={s} type="button" className={`seg__btn${s === size ? " is-on" : ""}`} aria-pressed={s === size} onClick={() => setSize(s)}>{SIZES[s].label}</button>
          ))}
        </div>
      </div>
      <div className="preview__stage" ref={stage}>
        <iframe
          ref={frameRef}
          id="frame"
          title="Preview of your page"
          src={src}
          style={{ width, height, transform: `translate(-50%, 12px) scale(${scale})` }}
        />
      </div>
    </section>
  );
});
