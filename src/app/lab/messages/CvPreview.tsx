"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import action from "@/components/Workstation/action.module.css";
import { PageMotionContext } from "@/components/RecordContact/pageMotion";
import { turnPreviews } from "./paperTurn";
import styles from "./preview.module.css";

const keycaps = ["E", "F", "G", "H", "I"];
const choices = ["0", "A", "B", "C", "D", ...keycaps];

const shortcutActions: Record<string, string> = {
  d: "a[download]",
  m: "button[aria-controls]",
  e: "button[data-copied]",
};

export function CvPreview({ children }: { children: ReactNode }) {
  const params = useSearchParams();
  const choice = params.get("v")?.toUpperCase() ?? "";
  const visible = choices.includes(choice);
  const turn = params.get("turn");
  const motion = turn === "leaf" || turn === "wrist" || turn === "flick" ? turnPreviews[turn] : null;

  useEffect(() => {
    if (choice !== "B") return;

    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]")) return;
      const selector = shortcutActions[event.key.toLowerCase()];
      if (!selector) return;
      const button = document.querySelector<HTMLElement>(`[data-cv-actions] > ${selector}`);
      if (!button || button.closest("[hidden],[inert]") || getComputedStyle(button).getPropertyValue("--letter-key") === "") return;
      if (document.querySelector('[data-cv-actions] [aria-expanded=true],dialog[open]')) return;
      event.preventDefault();
      button.focus({ preventScroll: true });
      button.click();
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [choice]);

  function show(option: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("v", option.toLowerCase());
    window.history.replaceState(null, "", url);
  }

  return <div className={styles.preview} data-keycaps={keycaps.includes(choice) || undefined}
    data-plain-controls={visible && !keycaps.includes(choice) || undefined} data-option={visible ? choice : undefined}>
    <PageMotionContext.Provider value={motion}>{children}</PageMotionContext.Provider>
    {visible && <nav aria-label="CV control variants" className={styles.choices}>
      {choices.map(option =>
        <button key={option} type="button" className={action.action} aria-pressed={option === choice}
          aria-label={option === "0" ? "Original controls" : `Option ${option}`} onClick={() => show(option)}>
          <span className={action.bracket}>{option}</span>
        </button>
      )}
    </nav>}
  </div>;
}
