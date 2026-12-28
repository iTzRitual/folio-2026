import { useEffect, useState } from "react";
import { sequenceIndex, sequenceKey, sequenceStudies } from "@/config/studySequence";
import { finishes } from "@/config/studyRail";
import { mobileComposition } from "@/lib/mobileComposition";
import { chooseFinish, chooseSequence, toggleCoast, toggleProfile, useCoastOptions } from "./choice";
import styles from "./switcher.module.css";

export function SequenceSwitcher({ current }: { current: number }) {
  const [collapsed, setCollapsed] = useState(false);
  const [compact, setCompact] = useState(false);
  const finite = sequenceStudies[current]?.id === "finite";
  const coast = finite || sequenceStudies[current]?.id === "coast";
  const { treatment, stopped, straighten, rounded } = useCoastOptions();
  useEffect(() => {
    const resize = () => setCompact(mobileComposition(innerWidth, innerHeight).compact);
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || compact || event.repeat) return;
      if (document.querySelector("dialog[open]")) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (!document.querySelector('[data-featured-project][data-active="true"]')?.getClientRects().length &&
        !document.querySelector("[data-project-controls]:not([hidden])")) return;
      if (document.querySelector("[data-project-controls]") && event.key.startsWith("Arrow")) return;
      if (event.key === "h") setCollapsed(value => !value);
      if (coast) {
        if (finite && event.key === "r") toggleProfile();
        const preset = finishes.find(item => item.key === event.key.toUpperCase());
        if (preset) chooseFinish(preset.id);
        if (event.code === "Space" && !(event.target instanceof Element && event.target.closest("button,a"))) {
          event.preventDefault();
          toggleCoast(finite);
        }
      }
      const n = sequenceStudies.length;
      const i = event.key === "ArrowLeft" ? (current + n - 1) % n :
        event.key === "ArrowRight" ? (current + 1) % n : sequenceStudies.findIndex((_, i) => sequenceKey(i) === event.key.toUpperCase());
      if (Number.isInteger(i) && sequenceStudies[i]) {
        event.preventDefault();
        chooseSequence(i);
      }
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", press);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", press);
    };
  }, [compact, current, coast, finite]);
  if (compact) return null;
  return (
    <nav className={`${styles.bar} ${styles.sequence}`} data-collapsed={collapsed} data-sequence-picker="" lang="pl" aria-label="Projekty w ruchu">
      {!collapsed && coast && <div className={styles.lists}>
        <button type="button" aria-keyshortcuts="8" onClick={() => chooseSequence(sequenceIndex("arc"))}>
          <span>8</span>Panorama II
        </button>
        <button type="button" aria-keyshortcuts={finite ? "X" : "F"} onClick={() => chooseSequence(sequenceIndex(finite ? "coast" : "finite"))}>
          <span>{finite ? "X" : "F"}</span>{finite ? "H+ ∞" : "H+ · 5"}
        </button>
        {finishes.map((item, i) => (
          <button key={item.id} type="button" aria-pressed={i === treatment} aria-keyshortcuts={item.key}
            onClick={() => chooseFinish(item.id)}>
            <span>{item.key}</span>{item.name}
          </button>
        ))}
        {finite && <button type="button" aria-keyshortcuts="R" aria-pressed={rounded} onClick={toggleProfile}>
          <span>R</span>Łagodny łuk
        </button>}
        <button type="button" aria-keyshortcuts="Space" aria-pressed={finite ? straighten : undefined} onClick={() => toggleCoast(finite)}>
          {finite ? "Prostowanie" : stopped ? "Wznów" : "Pauza"}
        </button>
      </div>}
      {!collapsed && !coast && <div className={styles.lists}>
        {sequenceStudies.map((item, i) => (
          <button key={item.id} type="button" aria-pressed={i === current} aria-keyshortcuts={sequenceKey(i)}
            onClick={() => chooseSequence(i)}>
            <span>{sequenceKey(i)}</span>{item.name}
          </button>
        ))}
      </div>}
      <button className={styles.choice} type="button" aria-keyshortcuts="H" aria-expanded={!collapsed}
        aria-label={collapsed ? "Pokaż warianty" : "Zwiń warianty"} title={collapsed ? "Pokaż warianty (H)" : "Zwiń warianty (H)"}
        onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <span className={styles.index}>{coast ? "H+" : String(current + 1).padStart(2, "0")}</span> : "H"}
      </button>
    </nav>
  );
}
