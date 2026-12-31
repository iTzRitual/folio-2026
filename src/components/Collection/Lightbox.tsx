import { useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent, type RefObject } from "react";
import { catalogue, leaves } from "./catalogue";
import type { Journey } from "./journey";
import type { stage } from "./theatre";
import hints from "../Workstation/sceneAction.module.css";
import styles from "./collection.module.css";
import { ShelfControls } from "./ShelfControls";

type Player = {
  state: Journey;
  view: RefObject<ReturnType<typeof stage> | null>;
  dialog: RefObject<HTMLDialogElement | null>;
};

export function Lightbox({ state, view, dialog }: Player) {
  const index = useSyncExternalStore(state.subscribe, state.snapshot, state.snapshot);
  const destination = useSyncExternalStore(state.subscribe, state.destination, state.destination);
  const companion = useSyncExternalStore(state.subscribe, state.companion, state.companion);
  useSyncExternalStore(state.subscribe, state.detail, state.detail);
  const second = companion < 0 ? null : catalogue[companion];
  const album = catalogue[index];
  const tip = useRef<HTMLDivElement>(null);

  function follow(e: PointerEvent<HTMLElement>, hit: number) {
    const node = tip.current;
    if (!node) return;
    if (e.pointerType === "touch" || hit < 0 || state.dragging || state.returning || state.opened < 1 ||
        state.flipping || (state.zoom > .025 && state.zoom < .94)) {
      node.removeAttribute("data-open");
      return;
    }
    const card = catalogue[hit];
    const picking = hit !== state.selected;
    const disc = state.hitVolume >= 0 && state.hitVolume !== state.volume ? "Take LP " + (state.hitVolume+1)
      : "Put on deck";
    const inside = leaves(card, state.wanted).length ? "Inside" : "";
    const label = picking ? "Pull " + card.title : !state.inspecting
      ? state.kinetic ? "Take out vinyl" : "View sleeve" : state.spreading ? "Close sleeve" : state.disc === hit ? disc
        : state.kinetic ? inside : state.reversed ? "Flip back" : "Flip sleeve";
    if (!label) {
      node.removeAttribute("data-open");
      return;
    }
    const text = "[ " + label + " ]";
    if (node.firstChild!.textContent !== text) node.firstChild!.textContent = text;
    const gutter = Math.min(innerWidth*.5, node.offsetWidth*.5+14);
    const x = Math.max(gutter,Math.min(innerWidth-gutter,e.clientX));
    const top = e.clientY > innerHeight-58;
    node.style.transform = "translate3d("+x+"px,"+(e.clientY+(top?-36:21))+"px,0) translateX(-50%)";
    node.toggleAttribute("data-above",top);
    node.toggleAttribute("data-open",true);
  }

  useLayoutEffect(() => {
    const ui = dialog.current!;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || (event.target instanceof Element && event.target.closest("[data-pressing-list]"))) return;
      event.preventDefault();
      event.stopPropagation();
      tip.current?.removeAttribute("data-open");
      state.scroll(event.deltaX, event.deltaY, event.deltaMode, event.timeStamp);
    };
    const away = () => {
      state.cancel();
      state.hover(-1);
      state.cursor.set(0,0);
    };
    ui.showModal();
    ui.focus({ preventScroll: true });
    ui.addEventListener("wheel",wheel,{ passive: false });
    window.addEventListener("blur",away);
    return () => {
      ui.close();
      ui.removeEventListener("wheel",wheel);
      window.removeEventListener("blur",away);
    };
  },[state, dialog]);

  function aim(event: PointerEvent<HTMLElement>) {
    const { clientX, clientY } = event;
    state.aim(clientX, clientY, window.innerWidth, window.innerHeight);
    return view.current?.hovered() ?? -1;
  }

  return <dialog ref={dialog} data-collection={state.edition} className={styles.exhibit} data-print={state.kinetic ? "" : undefined}
    data-lenis-prevent="" aria-label="My vinyl collection" aria-describedby="pressing-help" data-phase="wait"
    onCancel={event => {
      event.preventDefault();
      state.back();
    }}
    onKeyDown={event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Tab") return;
      tip.current?.removeAttribute("data-open");
      const pages = leaves(catalogue[destination], state.wanted);
      const step = state.edition === "c" && !state.inspecting ? (innerWidth > 1.07 * innerHeight ? 4 : 2) : 1;
      switch (event.key) {
        case "1":
        case "2":
        case "3":
          if (!event.repeat) state.choose(+event.key-1);
          break;
        case "g":
        case "G":
          if (!event.repeat) state.contents(state.sleevePage+1 < pages.length ? state.sleevePage+1 : -1);
          break;
        case "r":
        case "R":
          if (!state.kinetic || !state.inspecting) return;
          if (!event.repeat) state.spin();
          break;
        case "p":
        case "P":
          if (!event.repeat) state.put();
          break;
        case "s":
        case "S":
          if (!state.kinetic || !state.inspecting) return;
          if (!event.repeat) state.flipSleeve();
          break;
        case "f":
        case "F":
          if (!event.repeat) state.flip();
          break;
        case "ArrowUp": state.go(state.selected-step); break;
        case "ArrowLeft":
        case "PageUp": state.go(state.selected-1); break;
        case "ArrowDown": state.go(state.selected+step); break;
        case "ArrowRight":
        case "PageDown": state.go(state.selected+1); break;
        case "Home": state.go(0); break;
        case "End": state.go(catalogue.length-1); break;
        case " ":
        case "Enter":
          if (event.target instanceof HTMLButtonElement) return;
          if (!event.repeat) state.inspect();
          break;
        case "Escape":
          if (!event.repeat) state.back();
          break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
    }}>
    <div className={styles.stage} data-covers=""
      onPointerDown={event => {
        if (!event.isPrimary || event.button || state.returning) return;
        tip.current?.removeAttribute("data-open");
        event.currentTarget.setPointerCapture(event.pointerId);
        state.press(event.pointerId, event.clientX, event.clientY, event.timeStamp, aim(event));
      }}
      onPointerMove={event => {
        if (!event.isPrimary) return;
        if (state.dragging) state.move(event.pointerId, event.clientX, event.clientY, event.timeStamp, innerWidth, innerHeight);
        const hit = aim(event);
        if (state.dragging) state.skim(hit);
        follow(event,hit);
        if (event.pointerType !== "touch") state.hover(hit);
      }}
      onPointerUp={event => {
        if (!event.isPrimary) return;
        state.release(event.pointerId, event.timeStamp, aim(event));
        if (event.pointerType === "touch") state.cursor.set(0,0);
      }}
      onPointerLeave={() => {
        tip.current?.removeAttribute("data-open");
        state.cursor.set(0,0);
        state.hover(-1);
      }}
      onPointerCancel={() => state.cancel()}
      onLostPointerCapture={() => { if (state.dragging) state.cancel(); }}
    />
    {state.room && <div ref={tip} aria-hidden="true" className={hints.tip} data-record-tip=""><span /></div>}
    <ShelfControls state={state} destination={destination} comparing={!!second} />
    <div className={styles.footer} data-comparing={second ? "" : undefined}>
      <section data-now={index} aria-live="polite" aria-atomic="true" className={styles.label}>
        <div key={index}>
          <span className={styles.sr}>{index+1} of {catalogue.length}</span>
          <h3 data-long={album.title.length > 18 ? "" : undefined}>{album.title}</h3>
          <p>{album.artist}<span>{album.year}</span></p>
        </div>
      </section>
      {second && <section className={styles.label} aria-live="polite">
        <div>
          <h3 data-long={second.title.length > 18 ? "" : undefined}>{second.title}</h3>
          <p>{second.artist}<span>{second.year}</span></p>
        </div>
      </section>}
    </div>
    <span className={styles.sr} id="pressing-help">Use arrow keys, drag, or use your wheel to move between records. Enter takes out the record. {state.room && (state.kinetic ? "S flips the sleeve. F flips the vinyl. P sets it on the turntable. " : "F flips it over. P sets it on the turntable. ")}{state.kinetic && "1, 2 and 3 select an LP. G opens or turns the printed pages. R spins the record. "}Escape goes back.</span>
  </dialog>;
}
