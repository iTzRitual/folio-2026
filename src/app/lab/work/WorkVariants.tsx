import { useEffect, useRef, useState } from "react";
import type { WorkVariant } from "@/context/WorkPreviewContext";
import shared from "@/components/FolioStudies/Frames/switcher.module.css";
import styles from "./variants.module.css";

export const variants = [
  { key: "A", name: "Pełne opisy" },
  { key: "B", name: "Tylko tytuły" },
  { key: "C", name: "Tylko aktywny" },
  { key: "D", name: "Co zrobiłem" },
  { key: "E", name: "Rola obok tytułu" },
] as const;

function select(index: number) {
  const url = new URL(location.href);
  url.searchParams.set("variant", variants[(index + variants.length) % variants.length].key);
  history.replaceState(null, "", url);
  window.dispatchEvent(new Event("work-variant"));
}

export function WorkVariants({ variant }: { variant: WorkVariant }) {
  const bar = useRef<HTMLElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const index = variants.findIndex(item => item.key === variant);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.repeat ||
        !bar.current?.offsetWidth || document.querySelector("dialog[open]")) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (event.key === "h") setCollapsed(value => !value);
      const n = Number(event.key);
      if (variants[n - 1]) {
        event.preventDefault();
        select(n - 1);
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  return (
    <nav ref={bar} className={shared.bar + " " + styles.switcher} data-work-variants="" lang="pl"
      aria-label="Wariant podpisów" data-mini={collapsed}
      onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        select(index + (event.key === "ArrowRight" ? 1 : -1));
      }}>
      <button type="button" aria-label="Poprzedni wariant" onClick={() => select(index - 1)}>‹</button>
      {variants.map(({ key, name }, i) => (
        <button type="button" key={key} aria-pressed={variant === key} aria-label={key + " · " + name}
          aria-keyshortcuts={String(i + 1)} title={name} onClick={() => select(i)}>{key}</button>
      ))}
      <button type="button" className={styles.toggle} aria-expanded={!collapsed} aria-keyshortcuts="H"
        onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? "Pokaż warianty" : "Zwiń warianty"}>
        <span aria-live="polite">{collapsed ? variant : variants[index].name}</span>
      </button>
      <button type="button" aria-label="Następny wariant" onClick={() => select(index + 1)}>›</button>
    </nav>
  );
}
