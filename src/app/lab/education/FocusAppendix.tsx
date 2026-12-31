import { useLayoutEffect, useRef, useState } from "react";
import { ControllerFilm } from "./Appendix";
import { live, project } from "./controller";
import shared from "./education.module.css";
import styles from "./optionE.module.css";

export function FocusAppendix({ start, extent }: { start: number; extent?: number }) {
  const link = useRef<HTMLAnchorElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const target = useRef<HTMLSpanElement>(null);
  const touch = useRef(false);
  const [mode, setMode] = useState<"hover" | "touch" | "focus" | null>(null);

  useLayoutEffect(() => {
    const element = link.current, origin = slot.current, frame = target.current;
    if (!element || !origin || !frame || !mode) return;
    const place = () => {
      const from = origin.getBoundingClientRect();
      const to = frame.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const scale = to.width / from.width;
      const style = element.style;
      style.setProperty("--travel-x", to.left - from.left + "px");
      style.setProperty("--travel-y", to.top - from.top + "px");
      style.setProperty("--enlarge", String(scale));
    };
    const dismiss = (event: PointerEvent) => {
      if (!element.contains(event.target as Node) && event.target !== closeButton.current) setMode(null);
    };
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(frame);
    observer.observe(origin);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", close);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", close);
    };
  }, [mode]);

  return <>
    <a ref={link} className={styles.feature} href={live} target="_blank" rel="noopener noreferrer"
      style={{ scrollMarginTop: start }} data-mode={mode ?? undefined} data-grow={extent ? "" : undefined}
      aria-label="Appendix A · Controller Configurator · Try it live, opens in a new tab" aria-describedby="appendix-description"
      onPointerEnter={event => {
        if (event.pointerType === "mouse" && !mode) setMode("hover");
      }}
      onPointerLeave={() => { if (mode === "hover") setMode(null); }}
      onPointerDown={event => { touch.current = event.pointerType !== "mouse"; }}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setMode("focus"); }}
      onBlur={() => setMode(null)}
      onClick={event => {
        if (touch.current && event.detail && !mode && !event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          setMode("touch");
        }
      }}>
      <span className={styles.origin} ref={slot}>
        <span className={shared.film}><ControllerFilm /></span>
      </span>
      <span className={styles.project} style={extent ? { maxWidth: extent } : undefined}>
        <span className={styles.frame} ref={target} />
        <span className={extent ? styles.blurb : styles.words}>
          {!extent && <span>{project.title}</span>}
          <span id="appendix-description">I modeled the controller in Blender and built the configurator in Three.js.</span>
          {extent && <span aria-hidden="true" className={shared.action}>Try it live</span>}
        </span>
      </span>
      <span className={styles.prompt} aria-hidden="true">
        <span className={shared.action}>Appendix A</span>
        <span className={shared.action}>Try it live</span>
      </span>
    </a>
    {extent && mode === "touch" && <button className={styles.closePreview} ref={closeButton} type="button"
      aria-label="Close preview" onPointerDown={event => event.preventDefault()} onClick={() => setMode(null)}>×</button>}
  </>;
}
