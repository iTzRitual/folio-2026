"use client";

import { useState, useSyncExternalStore, useEffect } from "react";
import { ProjectReader } from "@/components/ProjectPost";
import type { PostVariant, Story } from "@/components/ProjectPost/types";
import { WorkPreviewContext } from "@/context/WorkPreviewContext";
import bar from "@/components/FolioStudies/Frames/switcher.module.css";
import Home from "../../page";
import styles from "./demo.module.css";

const modes = [
  { id: "A", title: "Z podpisu" },
  { id: "B", title: "Z kadru" },
  { id: "C", title: "Z taśmy" },
  { id: "D", title: "Wpis" },
] as const;

function read(): PostVariant {
  const key = new URLSearchParams(location.search).get("variant")?.toUpperCase();
  return modes.find(item => item.id === key)?.id ?? "A";
}

function select(index: number) {
  const url = new URL(location.href);
  url.searchParams.set("variant", modes[index].id);
  history.replaceState(null, "", url);
  window.dispatchEvent(new Event("post-variant"));
}

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("post-variant", update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("post-variant", update);
  };
}

function Switcher({ variant }: { variant: PostVariant }) {
  const [short, setShort] = useState(false);
  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat ||
        document.querySelector("dialog[open]") || event.target instanceof Element &&
          event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (event.key === "h") setShort(value => !value);
      const n = Number(event.key) - 1;
      if (!modes[n]) return;
      event.preventDefault();
      select(n);
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  return <nav className={bar.bar + " " + styles.switcher} aria-label="Wariant przejścia" lang="pl">
    {modes.map(({ id, title }, i) => <button key={id} type="button" aria-pressed={variant === id}
      aria-label={id + " · " + title} title={title} aria-keyshortcuts={String(i + 1)}
      onClick={() => select(i)}>{id}</button>)}
    {!short && <span>{modes.find(item => item.id === variant)?.title}</span>}
  </nav>;
}

export function Demo({ story }: { story: Story }) {
  const variant = useSyncExternalStore(subscribe, read, (): PostVariant => "A");
  return <WorkPreviewContext.Provider value="D">
    <ProjectReader variant={variant} story={story} base="/lab/case">
      <Home />
      <Switcher variant={variant} />
    </ProjectReader>
  </WorkPreviewContext.Provider>;
}
