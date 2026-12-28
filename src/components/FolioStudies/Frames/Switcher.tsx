"use client";

import { useEffect, useState } from "react";
import { frameStudies } from "@/config/studyFrames";
import { indexTypes } from "@/config/studyIndexType";
import { listStudies } from "@/config/studyLists";
import { mobileComposition } from "@/lib/mobileComposition";
import { chooseList, chooseType, stepChoice, useFrameChoice, useListChoice, useTypeChoice } from "./choice";
import styles from "./switcher.module.css";

function followLink(design: string) {
  const source = document.activeElement;
  const parent = source?.closest("[data-list-layout]");
  const slug = parent?.querySelector<HTMLElement>("[data-featured-project]")?.dataset.featuredProject;
  if (!slug || !parent) return;
  const link = source === parent.firstElementChild ? "first" : "last";
  const selector = `[data-list-layout="${design}"]:not([hidden]):not([inert]):has(> [data-featured-project="${slug}"]) > a:${link}-child`;
  const limit = performance.now() + 1500;
  function restore() {
    if (source !== document.activeElement && document.activeElement !== document.body) return;
    const target = document.querySelector<HTMLAnchorElement>(selector);
    if (target) target.focus({ preventScroll: true });
    else if (performance.now() < limit) requestAnimationFrame(restore);
  }
  requestAnimationFrame(restore);
}

export function FrameSwitcher() {
  const current = useFrameChoice();
  const list = useListChoice();
  const type = useTypeChoice();
  const comparingType = type >= 0;
  const index = comparingType ? type : list;
  const options = comparingType ? indexTypes : listStudies;
  const change = comparingType ? chooseType : chooseList;
  const [collapsed, setCollapsed] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const resize = () => setCompact(mobileComposition(innerWidth, innerHeight).compact);
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (mobileComposition(innerWidth, innerHeight).compact || document.querySelector("dialog[open]")) return;
      if (event.key === "h" && !event.repeat) setCollapsed(value => !value);
      if (!document.querySelector('[data-featured-project][data-active="true"]')?.getClientRects().length) return;
      if (/^[0-5]$/.test(event.key)) {
        event.preventDefault();
        if (!event.repeat) {
          const index = Number(event.key);
          if (!comparingType) followLink(listStudies[index].id);
          change(index);
        }
        return;
      }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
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
  }, [change, comparingType]);

  if (compact) return null;
  const item = frameStudies[current];
  return (
    <nav className={styles.bar} data-collapsed={collapsed} lang="pl" aria-label="Wariant podglądu projektów">
      <div className={styles.lists} role="group" aria-label={comparingType ? "Typografia listy" : "Układ listy"}>
        {options.map((list, i) => (
          <button type="button" key={list.id} aria-pressed={i === index} aria-keyshortcuts={String(i)}
            onClick={() => change(i)}>
            <span>{i}</span>{list.name}
          </button>
        ))}
      </div>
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
