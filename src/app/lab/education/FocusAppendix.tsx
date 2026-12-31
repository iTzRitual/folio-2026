import { useLayoutEffect, useRef, useState } from "react";
import { ControllerFilm } from "@/components/ControllerFilm";
import { thesisAppendix } from "@/data/content";
import { live, project } from "./controller";
import shared from "./education.module.css";
import styles from "./optionE.module.css";

export type AppendixStyle = "spread" | "glass" | "overlay" | "note" | "cinema";

type Props = { start: number; extent: number; variant: AppendixStyle; inset?: number };

export function FocusAppendix({ start, extent, variant, inset }: Props) {
  const grow = variant !== "spread";
  const preview = !!inset || variant === "glass" || !grow;
  const link = useRef<HTMLAnchorElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const target = useRef<HTMLSpanElement>(null);
  const [intent, setIntent] = useState<"hover" | "focus" | null>(null);
  const mode = preview ? intent : null;

  useLayoutEffect(() => {
    const element = link.current, origin = slot.current, frame = target.current;
    if (!element || !origin || !frame || !mode) return;
    const row = element.parentElement;
    const place = () => {
      const from = origin.getBoundingClientRect();
      const style = element.style;
      if (row && grow) {
        const height = row.getBoundingClientRect().bottom - from.top;
        const cinema = variant === "cinema";
        const room = cinema ? Math.max(0, from.top - 32) : 0;
        const limit = cinema ? extent * .59 : inset ?? extent * .55;
        const maxScale = cinema ? 4 : variant === "glass" ? 2.2 : 2.55;
        const width = Math.min((height + room) * 1.6, limit, from.width * maxScale);
        style.setProperty("--film-width", width + "px");
        style.setProperty("--lift", Math.max(0, width / 1.6 - height) + "px");
      }
      const to = frame.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const scale = to.width / from.width;
      style.setProperty("--travel-x", to.left - from.left + "px");
      style.setProperty("--travel-y", to.top - from.top + "px");
      style.setProperty("--enlarge", String(scale));
    };
    const dismiss = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) setIntent(null);
    };
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIntent(null);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(frame);
    observer.observe(origin);
    if (row && grow) observer.observe(row);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", close);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", close);
    };
  }, [mode, extent, variant, grow, inset]);

  return (
    <a ref={link} className={styles.feature} href={live} target="_blank" rel="noopener noreferrer"
      style={{ scrollMarginTop: start }} data-mode={mode ?? undefined} data-grow={grow ? variant : undefined}
      aria-label="Appendix A · Controller Configurator · Try it live, opens in a new tab" aria-describedby="appendix-description"
      onPointerEnter={event => {
        if (event.pointerType === "mouse" && !mode && preview) setIntent("hover");
      }}
      onPointerLeave={() => { if (intent === "hover") setIntent(null); }}
      onFocus={event => { if (preview && event.currentTarget.matches(":focus-visible")) setIntent("focus"); }}
      onBlur={() => setIntent(null)}>
      {variant === "cinema" && <span className={styles.curtain} aria-hidden="true" />}
      <span className={styles.origin} ref={slot}>
        <span className={shared.film}><ControllerFilm /></span>
      </span>
      <span className={styles.project} style={grow ? { maxWidth: extent } : undefined}>
        <span className={styles.frame} ref={target} />
        <span className={grow ? styles.blurb : styles.words}>
          {!grow && <span>{project.title}</span>}
          {variant === "cinema" && <span>Appendix A</span>}
          <span id="appendix-description">{thesisAppendix.description}</span>
          {grow && <span aria-hidden="true" className={shared.action}>{variant === "glass" || variant === "cinema" ? "Try it live" : ""}</span>}
        </span>
      </span>
      <span className={styles.prompt} aria-hidden="true">
        <span className={shared.action}>Appendix A</span>
        <span className={shared.action}>Try it live</span>
      </span>
    </a>
  );
}
