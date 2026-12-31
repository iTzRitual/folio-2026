import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/constants";
import type { RecordPlayer } from "@/lib/recordPlayer";
import { appleAlbum, catalogue } from "./catalogue";
import { LocalTracks } from "./LocalTracks";
import styles from "./deckPlayer.module.css";

export type DeckView = "cabinet" | "desk" | "cv" | "crt" | "skate";

type Props = {
  index: number;
  player: RecordPlayer;
  host: HTMLDialogElement;
  place: DeckView;
  compact: boolean;
  cueing: boolean;
  setCompact: (compact: boolean) => void;
  close: (keyboard: boolean) => void;
};

function AlbumFrame({ index, part }: { index: number; part: number }) {
  const [delayed, setDelayed] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const album = catalogue[index];
  const path = appleAlbum(index,part);

  useEffect(() => {
    if (ready) return;
    const timeout = setTimeout(() => setDelayed(true), CONFIG.workstation.VINYL.MUSIC_READY_MS);
    return () => clearTimeout(timeout);
  }, [ready, attempt]);

  if (!path) return null;
  return <div className={styles.apple}>
    {!ready && <div role="status" className={styles.loading}>
      {delayed ? <button type="button" onClick={() => { setDelayed(false); setAttempt(n => n + 1); }}>
        [ Reload Apple Music ]
      </button> : "Opening Apple Music…"}
    </div>}
    <iframe key={attempt} title={album.title + " · " + album.artist + " on Apple Music"}
      height="450" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setReady(true)}
      src={"https://embed.music.apple.com/" + path + "?theme=dark"} />
  </div>;
}

export function DeckPlayer({ index, player, host, place, compact, cueing, setCompact, close }: Props) {
  const album = catalogue[index];
  const [part, setPart] = useState(0);
  const path = appleAlbum(index,part);
  const names = album.id === "firestarter" ? ["Original EP","Andy C remix"] : ["Part 1","Part 2"];
  const toggle = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [tracks, setTracks] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);

  useLayoutEffect(() => {
    if (!host.open) host.setAttribute("open", "");
    return () => {
      if (host.matches(":modal")) host.focus({ preventScroll: true });
      else host.removeAttribute("open");
    };
  }, [host]);

  useLayoutEffect(() => {
    if (!compact) return;
    if (place === "skate" && host.matches(":modal")) host.focus({ preventScroll: true });
    else if (content.current?.contains(document.activeElement)) toggle.current?.focus({ preventScroll: true });
  }, [compact, host, place]);

  useLayoutEffect(() => {
    const panel = content.current;
    if (!panel || compact) return;
    const update = () => { panel.tabIndex = panel.scrollHeight > panel.clientHeight ? 0 : -1; };
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    for (const child of panel.children) observer.observe(child);
    update();
    return () => observer.disconnect();
  }, [compact, tracks, part]);

  useLayoutEffect(() => {
    if (tracks.length && document.activeElement === picker.current) {
      content.current?.querySelector("audio")?.focus({ preventScroll: true });
    }
  }, [tracks]);

  useEffect(() => {
    const stop = () => setDrag(false);
    const enter = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) setDrag(true);
    };
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) stop();
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", stop);
    window.addEventListener("dragend", stop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", stop);
      window.removeEventListener("dragend", stop);
    };
  }, []);

  return <section aria-label={tracks.length ? "Local player" : "Apple Music player"}
    data-deck-player={tracks.length ? "local" : "apple"} data-place={place} data-compact={compact || undefined}
    className={styles.player} data-lenis-prevent="" inert={cueing} data-cueing={cueing || undefined}
    onKeyDown={event => {
      if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing || event.repeat) return;
      event.stopPropagation();
      event.preventDefault();
      if (compact) close(true);
      else setCompact(true);
    }}
    onDragOver={event => {
      if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    }}
    onDrop={event => {
      event.preventDefault();
      const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith("audio/"));
      if (!files.length) return;
      setTracks(files);
      setCompact(false);
    }}>
    <header>
      <button ref={toggle} type="button" className={styles.title} aria-expanded={!compact} aria-controls="deck-album"
        aria-label={compact ? "Show album" : "Minimize album"} onClick={() => setCompact(!compact)}>
        <svg className={styles.record} width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="11" cy="11" r="9.5"/><circle cx="11" cy="11" r="3.3"/><path d="M4.6 10A6.5 6.5 0 0 1 10 4.6M17.4 12A6.5 6.5 0 0 1 12 17.4"/>
        </svg>
        <span>{tracks.length ? "Local tracks" : album.title}</span>
        <svg className={styles.chevron} width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m3 6 5 5 5-5" />
        </svg>
      </button>
      {tracks.length ? <button type="button" onClick={event => {
        if (!event.detail) toggle.current?.focus({ preventScroll: true });
        setTracks([]);
      }}>Apple Music</button>
        : <a target="_blank" rel="noopener noreferrer" href={"https://music.apple.com/" + path}>Apple Music ↗</a>}
      <button type="button" aria-label="Close album" onClick={event => close(!event.detail)}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M4 4l12 12M4 16L16 4"/>
        </svg>
      </button>
    </header>
    {!compact && <label className={styles.audioFiles}>
      Open local audio files
      <input ref={picker} type="file" accept="audio/*" multiple onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        if (files.length) setTracks(files);
        event.currentTarget.value = "";
      }} />
    </label>}
    <div ref={content} id="deck-album" role="region" aria-label="Album tracks" className={styles.content} inert={compact}>
      {tracks.length ? <LocalTracks files={tracks} player={player} /> : <>
        {album.apple.length > 1 && <nav aria-label="Album parts" className={styles.parts}>
          {album.apple.map((url,n) => <button key={url} type="button" aria-pressed={part === n}
            onClick={() => setPart(n)}>{names[n]}</button>)}
        </nav>}
        <AlbumFrame key={part} index={index} part={part} />
      </>}
    </div>
    {drag && <span className={styles.drop}>Drop audio here</span>}
  </section>;
}
