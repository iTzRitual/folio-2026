"use client";

import { useState, useSyncExternalStore, useEffect, useMemo } from "react";
import { ProjectReader } from "@/components/ProjectPost";
import { IndexTurnContext } from "@/components/ProjectPost/Surface";
import type { Story } from "@/components/ProjectPost/types";
import { WorkPreviewContext } from "@/context/WorkPreviewContext";
import bar from "@/components/FolioStudies/Frames/switcher.module.css";
import Home from "../../page";
import { PlayerPicker, PlayerStudy, players } from "./Player";
import { createIndexTurn } from "./turn";
import styles from "./demo.module.css";

const modes = [
  { id: "A", title: "Z podpisu" },
  { id: "B", title: "Z kadru" },
  { id: "C", title: "Z taśmy" },
  { id: "D", title: "Wpis" },
] as const;

const readers = [
  { id: "E", title: "Jak na głównej" },
  { id: "F", title: "Kolumna" },
  { id: "G", title: "Mały podpis" },
  { id: "H", title: "Indeks" },
] as const;

const effects = [
  { value: "", label: "Curl", title: "Samo zagięcie" },
  { value: "1", label: "Reveal", title: "Zasłonięcie i odsłonięcie wierszy" },
  { value: "quote", label: "Quote", title: "Podświetlanie liter przy przewijaniu" },
] as const;

function select(group: "reader" | "variant" | "reveal" | "player", value: string) {
  const url = new URL(location.href);
  if (group === "reader") url.searchParams.delete("variant");
  if (value) url.searchParams.set(group, value);
  else url.searchParams.delete(group);
  history.replaceState(history.state, "", url);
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

function Switcher({ current, reveal }: { current: typeof modes[number] | typeof readers[number]; reveal: string }) {
  const compare = readers.some(item => item.id === current.id);
  const options = compare ? readers : modes;
  const param = compare ? "reader" : "variant";
  const [short, setShort] = useState(false);
  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat ||
        document.querySelector("dialog[open]") || event.target instanceof Element &&
          event.target.closest("input,textarea,select,[contenteditable],[role=slider]")) return;
      if (event.key === "h") setShort(value => !value);
      const n = Number(event.key) - 1;
      if (!options[n]) return;
      event.preventDefault();
      select(param, options[n].id);
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [options, param]);
  return <nav className={bar.bar + " " + styles.switcher} aria-label="Wariant przejścia" lang="pl">
    {options.map(({ id, title }, i) => <button key={id} type="button" aria-pressed={current.id === id}
      aria-label={id + " · " + title} title={title} aria-keyshortcuts={String(i + 1)}
      onClick={() => select(param, id)}>{id}</button>)}
    {!short && <span>{current.title}</span>}
    {compare && <div role="group" aria-label="Animacja tekstu" className={styles.effects}>
      {effects.map(({ value, label, title }) => <button key={label} type="button" aria-pressed={reveal === value}
        title={title} onClick={() => select("reveal", value)}>{label}</button>)}
    </div>}
  </nav>;
}

export function Demo({ story }: { story: Story }) {
  const query = useSyncExternalStore(subscribe, () => location.search, () => "");
  const params = new URLSearchParams(query);
  const variant = modes.find(item => item.id === params.get("variant")?.toUpperCase());
  const reader = readers.find(item => item.id === params.get("reader"));
  const player = reader?.id === "H" ? players.find(item => item.id === params.get("player")) : undefined;
  const turn = useMemo(() => {
    const motion = new URLSearchParams(query).get("turn");
    return motion === "roll" || motion === "wipe" ? createIndexTurn(motion) : null;
  }, [query]);
  return <WorkPreviewContext.Provider value="D">
    <IndexTurnContext value={reader?.id === "H" ? turn : null}>
      <PlayerStudy mode={player?.id}>
        <ProjectReader variant={reader ? "D" : variant?.id ?? "D"} story={story} base="/lab/case"
          tools={player && <PlayerPicker mode={player.id} select={id => select("player", id)} />}>
          <Home />
          <Switcher current={reader ?? variant ?? readers[0]} reveal={params.get("reveal") ?? ""} />
        </ProjectReader>
      </PlayerStudy>
    </IndexTurnContext>
  </WorkPreviewContext.Provider>;
}
