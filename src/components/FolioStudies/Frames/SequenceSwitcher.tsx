import { useEffect, useState } from "react";
import { sequenceStudies } from "@/config/studySequence";
import { mobileComposition } from "@/lib/mobileComposition";
import { chooseSequence } from "./choice";
import styles from "./switcher.module.css";

export function SequenceSwitcher({ current }: { current: number }) {
  const [collapsed, setCollapsed] = useState(false);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const resize = () => setCompact(mobileComposition(innerWidth, innerHeight).compact);
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || compact || event.repeat) return;
      if (document.querySelector("dialog[open]")) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (!document.querySelector('[data-featured-project][data-active="true"]')?.getClientRects().length) return;
      if (document.querySelector("[data-project-controls]") && event.key.startsWith("Arrow")) return;
      if (event.key === "h") setCollapsed(value => !value);
      const n = sequenceStudies.length;
      const i = event.key === "ArrowLeft" ? (current + n - 1) % n :
        event.key === "ArrowRight" ? (current + 1) % n : event.key === "0" ? 9 : Number(event.key) - 1;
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
  }, [compact, current]);
  if (compact) return null;
  return (
    <nav className={`${styles.bar} ${styles.sequence}`} data-collapsed={collapsed} lang="pl" aria-label="Projekty w ruchu">
      {!collapsed && <div className={styles.lists}>
        {sequenceStudies.map((item, i) => (
          <button key={item.id} type="button" aria-pressed={i === current} aria-keyshortcuts={String((i + 1) % 10)}
            onClick={() => chooseSequence(i)}>
            <span>{(i + 1) % 10}</span>{item.name}
          </button>
        ))}
      </div>}
      <button className={styles.choice} type="button" aria-keyshortcuts="H" aria-expanded={!collapsed}
        aria-label={collapsed ? "Pokaż warianty" : "Zwiń warianty"} title={collapsed ? "Pokaż warianty (H)" : "Zwiń warianty (H)"}
        onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? <span className={styles.index}>{String(current + 1).padStart(2, "0")}</span> : "H"}
      </button>
    </nav>
  );
}
