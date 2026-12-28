"use client";

import { useEffect, useState } from "react";
import { frameStudies } from "@/config/studyFrames";
import { mobileComposition } from "@/lib/mobileComposition";
import { stepChoice, useFrameChoice } from "./choice";
import styles from "./switcher.module.css";

export function FrameSwitcher() {
  const current = useFrameChoice();
  const [collapsed, setCollapsed] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const resize = () => setCompact(mobileComposition(innerWidth, innerHeight).compact);
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (mobileComposition(innerWidth, innerHeight).compact || document.querySelector("dialog[open]")) return;
      if (event.key === "h" && !event.repeat) setCollapsed(value => !value);
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (!document.querySelector('[data-featured-project][data-active="true"]')?.getClientRects().length) return;
      event.preventDefault();
      if (!event.repeat) stepChoice(event.key === "ArrowRight" ? 1 : -1);
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", press);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", press);
    };
  }, []);

  if (compact) return null;
  const item = frameStudies[current];
  return (
    <nav className={styles.bar} data-collapsed={collapsed} lang="pl" aria-label="Wariant podglądu projektów">
      <button type="button" aria-label="Poprzedni wariant" aria-keyshortcuts="ArrowLeft" onClick={() => stepChoice(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
      </button>
      <button type="button" className={styles.choice} aria-keyshortcuts="H" aria-expanded={!collapsed}
        title={collapsed ? "Pokaż przełącznik (H)" : "Zwiń przełącznik (H)"} onClick={() => setCollapsed(!collapsed)}>
        <span aria-live="polite">
          <span className={styles.index}>{String(current + 1).padStart(2, "0")}</span>
          <strong>{item.name}</strong>
        </span>
      </button>
      <button type="button" aria-label="Następny wariant" aria-keyshortcuts="ArrowRight" onClick={() => stepChoice(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
      </button>
    </nav>
  );
}
