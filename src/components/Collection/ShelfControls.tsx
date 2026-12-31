import {
  useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent,
} from "react";
import { appleAlbum, catalogue, leaves } from "./catalogue";
import type { Journey } from "./journey";
import sleevePreviews from "./sleevePreviews.json";
import action from "../Workstation/action.module.css";
import styles from "./controls.module.css";

const previews: Readonly<Record<string, string>> = sleevePreviews;
const albumName = (i: number) => catalogue[i].artist + " — " + catalogue[i].title;

function pull(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType === "touch" || event.currentTarget.disabled ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const button = event.currentTarget;
  const bounds = button.getBoundingClientRect();
  const x = event.clientX - bounds.left - bounds.width * .5;
  const y = event.clientY - bounds.top - bounds.height * .5;
  button.style.setProperty("--pull-x", Math.max(-7, Math.min(7, x * .26)) + "px");
  button.style.setProperty("--pull-y", Math.max(-5, Math.min(5, y * .32)) + "px");
}

function release({currentTarget}: PointerEvent<HTMLButtonElement>) {
  currentTarget.style.removeProperty("--pull-x");
  currentTarget.style.removeProperty("--pull-y");
}

function Command({ children, ...props }: ComponentProps<"button">) {
  return <button type="button" className={action.action} onPointerMove={pull} onPointerLeave={release} onPointerCancel={release} {...props}>
    <span className={action.bracket}>{children}</span>
  </button>;
}

function Arrow({ back = false }: { back?: boolean }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor"
    strokeWidth="1.85" style={{ rotate: back ? "180deg" : undefined }}><path d="M1 9h15m-6-6 6 6-6 6" /></svg>;
}

function AlbumList({ state, selected }: { state: Journey; selected: number }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", time: 0 });
  const intent = useRef<"hover" | "tap" | "keyboard">("keyboard");
  const grace = useRef<number | undefined>(undefined);
  const [active, setActive] = useState(-1);
  const [pointed, setPointed] = useState(-1);
  const open = active >= 0;
  const highlighted = pointed < 0 ? active : pointed;

  useLayoutEffect(() => {
    if (!open || !state.kinetic) return;
    state.hover(highlighted === selected ? -1 : highlighted);
    return () => state.hover(-1);
  }, [open, state, selected, highlighted]);

  useLayoutEffect(() => {
    if (!open) return;
    if (intent.current !== "hover") list.current?.focus({ preventScroll: true });
    const target = list.current?.children[active] as HTMLElement | undefined;
    target?.scrollIntoView({ block: intent.current === "keyboard" ? "nearest" : "center", behavior: "instant" });
  }, [open, active]);

  useLayoutEffect(() => {
    if (!open) return;
    const dismiss = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || intent.current !== "hover") return;
      event.stopPropagation();
      event.preventDefault();
      setActive(-1);
      setPointed(-1);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => {
      window.clearTimeout(grace.current);
      document.removeEventListener("keydown", dismiss, true);
    };
  }, [open]);

  function leave(event: PointerEvent) {
    if (event.pointerType !== "mouse" || intent.current !== "hover") return;
    window.clearTimeout(grace.current);
    grace.current = window.setTimeout(() => close(false), 160);
  }
  function close(focus = true) {
    window.clearTimeout(grace.current);
    setPointed(-1);
    setActive(-1);
    search.current.text = "";
    if (focus) trigger.current?.focus({ preventScroll: true });
  }
  function choose(i: number) {
    state.go(i);
    close();
    trigger.current?.closest("dialog")?.focus({ preventScroll: true });
  }
  function keys(event: KeyboardEvent) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey || key === "Tab") return;
    if (!open && key !== "ArrowDown" && key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    window.clearTimeout(grace.current);
    intent.current = "keyboard";
    setPointed(-1);
    if (!open) return setActive(selected);
    if (key === "Escape") return close();
    if (key === "Enter" || key === " ") return choose(highlighted);
    if (key === "Home") return setActive(0);
    if (key === "End") return setActive(catalogue.length - 1);
    if (key === "ArrowUp" || key === "PageUp") return setActive(Math.max(0, active - (key === "ArrowUp" ? 1 : 6)));
    if (key === "ArrowDown" || key === "PageDown") return setActive(Math.min(catalogue.length - 1, active + (key === "ArrowDown" ? 1 : 6)));
    if (key.length !== 1) return;
    const prefix = event.timeStamp - search.current.time < 700 ? search.current.text : "";
    const text = prefix + key.toLocaleLowerCase();
    search.current = { text, time: event.timeStamp };
    const next = catalogue.findIndex(item =>
      [item.artist, item.title].some(value => value.toLocaleLowerCase().startsWith(text)));
    if (next >= 0) setActive(next);
  }
  return <>
    {open && <div aria-hidden="true" className={styles.scrim} data-pressing-list=""
      onPointerDown={event => { event.preventDefault(); close(intent.current !== "hover"); }} />}
    <div className={styles.picker} data-pressing-list="" onKeyDown={keys}
      onPointerEnter={event => {
        window.clearTimeout(grace.current);
        if (event.pointerType !== "mouse" || open) return;
        intent.current = "hover";
        setActive(selected);
      }}
      onPointerLeave={leave}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close(false);
      }}>
      <Command ref={trigger} aria-label="Vinyl collection" aria-haspopup="listbox" aria-controls={open ? id : undefined} aria-expanded={open}
        onClick={event => {
          if (open && intent.current === "hover") {
            list.current?.focus({ preventScroll: true });
            return;
          }
          if (open) return close();
          intent.current = event.detail ? "tap" : "keyboard";
          setActive(selected);
        }}>
        <span>Vinyl<span className={styles.fullLabel}> collection</span></span>
        <svg className={styles.down} aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
          <path d="m3.5 6.5 5.5 5.3 5.5-5.3" stroke="currentColor" strokeWidth="1.9" fill="none" />
        </svg>
      </Command>
      {open && <div ref={list} id={id} role="listbox" tabIndex={0} aria-label="Select album" className={styles.list}
        aria-activedescendant={id + "-" + highlighted} onPointerLeave={() => setPointed(-1)} onMouseDown={event => event.preventDefault()}>
        {catalogue.map((album, i) => <div key={album.id} id={id + "-" + i} role="option"
          aria-label={albumName(i)} aria-selected={i === selected} data-active={highlighted === i || undefined}
          onPointerEnter={event => { if (event.pointerType === "mouse") setPointed(i); }}
          onClick={() => choose(i)}>
          <span className={styles.art} style={{ backgroundImage: `url(${previews[album.id]})` }} />
          <span className={styles.legend}><strong>{album.title}</strong><small>{album.artist}</small></span>
        </div>)}
      </div>}
    </div>
  </>;
}

export function ShelfControls({ state, destination, comparing }: {
  state: Journey; destination: number; comparing: boolean;
}) {
  const choice = catalogue[destination];
  const pages = leaves(choice, state.wanted);
  const sheet = pages[state.sleevePage];
  const side = choice.sides[state.wanted * 2 + Number(state.reversed)];

  const printing = !!sheet;
  const previous = useRef(printing);
  const detail = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (printing !== previous.current) detail.current?.focus({ preventScroll: true });
    previous.current = printing;
  }, [printing]);

  return <div className={styles.controls} data-comparing={comparing || undefined} data-printing={!!sheet || undefined}>
    <header className={styles.header}>
      <Command aria-label={state.source.cabinet ? "Back to cabinet" : "Back to desk"} aria-keyshortcuts="Escape" onClick={() => state.leave()}>
        <svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14" stroke="currentColor" strokeWidth="2" fill="none">
          <path d="M8.5 2 3.5 7l5 5" />
        </svg><span className={styles.fullLabel}>{state.source.cabinet ? "Back to cabinet" : "Back to desk"}</span>
      </Command>
      <AlbumList state={state} selected={destination} />
    </header>
    <p className={styles.loading} role="status">Opening collection…</p>
    <nav className={styles.arrows} aria-label="Records">
      <Command disabled={destination === 0} aria-label="Previous record" aria-keyshortcuts="ArrowLeft"
        onClick={() => state.go(state.selected-1)}><Arrow back /></Command>
      <Command disabled={destination === catalogue.length-1} aria-label="Next record" aria-keyshortcuts="ArrowRight"
        onClick={() => state.go(state.selected+1)}><Arrow /></Command>
    </nav>
    <div className={styles.paper}>
      {sheet ? <nav className={styles.prints} aria-label="Printed material">
        {pages.length > 1 && <Command aria-label="Previous print" data-detail-control=""
          onClick={() => state.contents((state.sleevePage+pages.length-1)%pages.length)}><Arrow back /></Command>}
        <Command ref={detail} data-detail-control="" onClick={() => state.contents(-1)}>
          {sheet.name}{pages.length > 1 ? " " + (state.sleevePage+1) + "/" + pages.length : ""} ×
        </Command>
        {pages.length > 1 && <Command aria-label="Next print" data-detail-control=""
          onClick={() => state.contents((state.sleevePage+1)%pages.length)}><Arrow /></Command>}
      </nav> : <>
        {state.kinetic && <Command className={action.action + " " + styles.detail} data-detail-control=""
          aria-keyshortcuts="S" onClick={() => state.flipSleeve()}>Flip sleeve</Command>}
        <Command onClick={() => state.inspect()} aria-keyshortcuts="Enter">
          <span className={styles.draw}>{state.kinetic ? "Take out vinyl" : "View sleeve"}</span>
          <span className={styles.store}>Put back</span>
        </Command>
        {state.kinetic && pages.length > 0 && <span className={styles.detail}>
          <Command ref={detail} aria-keyshortcuts="G" data-detail-control="" onClick={() => state.contents(0)}>Inside</Command>
        </span>}
      </>}
    </div>
    {state.kinetic && !sheet && <nav aria-label="Physical edition" className={styles.pressings}>
      {choice.media.length > 1 && choice.media.map((_, n) =>
        <Command key={n} data-detail-control="" aria-label={"Select LP " + (n+1)} aria-keyshortcuts={String(n+1)}
          aria-pressed={state.wanted === n} onClick={() => state.choose(n)}>LP {n+1}</Command>)}
      <span className={styles.side} aria-live="polite" aria-atomic="true"
        style={choice.media.length > 1 ? { gridColumn: (state.wanted + 1) + " / span 1" } : undefined}>
        Side {side}
      </span>
    </nav>}
    {state.room && !sheet && <nav className={styles.record} aria-label="Record controls">
      {state.kinetic && <Command data-detail-control="" aria-keyshortcuts="R" onClick={() => state.spin()}>Spin</Command>}
      <Command data-detail-control="" aria-keyshortcuts="P" onClick={() => state.put()}
        aria-label={appleAlbum(destination) ? "Put on deck and open album in Apple Music" : undefined}>Put on deck</Command>
      <Command data-detail-control="" aria-keyshortcuts="F" onClick={() => state.flip()}>
        {state.kinetic ? "Flip vinyl" : state.reversed ? "Flip back" : "Flip sleeve"}
      </Command>
    </nav>}
  </div>;
}
