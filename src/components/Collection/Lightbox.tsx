import { useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent, type RefObject } from "react";
import { appleAlbum, catalogue, leaves } from "./catalogue";
import type { Journey } from "./journey";
import type { stage } from "./theatre";
import hints from "../Workstation/sceneAction.module.css";
import styles from "./collection.module.css";

type Player = {
  state: Journey;
  view: RefObject<ReturnType<typeof stage> | null>;
  dialog: RefObject<HTMLDialogElement | null>;
};

function Arrow({ back = false }: { back?: boolean }) {
  return <svg aria-hidden="true" width="32" height="22" viewBox="0 0 32 22" fill="none" stroke="currentColor"
    strokeWidth="1.5" style={{ rotate: back ? "180deg" : undefined }}><path d="M1 11h29m-10-10 10 10-10 10" /></svg>;
}

export function Lightbox({ state, view, dialog }: Player) {
  const index = useSyncExternalStore(state.subscribe, state.snapshot, state.snapshot);
  const destination = useSyncExternalStore(state.subscribe, state.destination, state.destination);
  const companion = useSyncExternalStore(state.subscribe, state.companion, state.companion);
  useSyncExternalStore(state.subscribe, state.detail, state.detail);
  const choice = catalogue[destination];
  const pages = leaves(choice,state.wanted);
  const sheet = pages[state.sleevePage];
  const second = companion < 0 ? null : catalogue[companion];
  const album = catalogue[index];
  const available = !!appleAlbum(destination);
  const putLabel = "Put on deck";
  const tip = useRef<HTMLDivElement>(null);

  function follow(e: PointerEvent<HTMLElement>, hit: number) {
    const node = tip.current;
    if (!node) return;
    if (e.pointerType === "touch" || hit < 0 || state.dragging || state.returning || state.opened < 1 ||
        (state.turn > 0 && state.turn < 1) || (state.zoom > .025 && state.zoom < .94)) {
      node.removeAttribute("data-open");
      return;
    }
    const card = catalogue[hit];
    const picking = hit !== state.selected;
    const disc = state.hitVolume >= 0 && state.hitVolume !== state.volume ? "Take LP " + (state.hitVolume+1)
      : state.kinetic ? "Drag to spin" : putLabel;
    const label = picking ? "Pull " + card.title : !state.inspecting
      ? "View sleeve" : state.spreading ? "Close sleeve" : state.disc === hit ? disc : state.reversed ? "Flip back" : "Flip sleeve";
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
      if (event.ctrlKey || event.metaKey) return;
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
      if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Tab" || event.target instanceof HTMLSelectElement) return;
      tip.current?.removeAttribute("data-open");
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
    <div className={styles.header}>
      <button type="button" className={styles.exit} onClick={() => state.leave()} aria-keyshortcuts="Escape">
        <Arrow back /><span>{state.source.cabinet ? "Back to cabinet" : "Back to desk"}</span>
      </button>
      <h2 className={styles.pick}>
        Vinyl collection <span aria-hidden="true">⌄</span>
        <select data-pressing-list="" aria-label="Select album" value={choice.id}
          onChange={event => {
            const next = catalogue.findIndex(item => item.id === event.target.value);
            if (next >= 0) state.go(next);
            dialog.current?.focus({ preventScroll: true });
          }}>
          {catalogue.map(item => <option key={item.id} value={item.id}>{item.artist} — {item.title}</option>)}
        </select>
      </h2>
    </div>
    {state.kinetic && <nav aria-label="Physical edition" className={styles.edition}>
      {sheet ? <>
        {pages.length > 1 && <button type="button" aria-label="Previous print" data-detail-control=""
          onClick={() => state.contents((state.sleevePage+pages.length-1)%pages.length)}><Arrow back /></button>}
        <button type="button" data-detail-control="" onClick={() => state.contents(-1)}>
          [ {sheet.name}{pages.length > 1 ? " " + (state.sleevePage+1) + "/" + pages.length : ""} × ]
        </button>
        {pages.length > 1 && <button type="button" aria-label="Next print" data-detail-control=""
          onClick={() => state.contents((state.sleevePage+1)%pages.length)}><Arrow /></button>}
      </> : <>
        {choice.media.length > 1 && choice.media.map((_,n) => <button key={n} type="button" data-detail-control=""
          aria-label={"Select LP " + (n+1)} aria-keyshortcuts={String(n+1)}
          aria-pressed={state.wanted === n} onClick={() => state.choose(n)}>
          LP {n+1}
        </button>)}
        <span className={styles.side} aria-live="polite">Side {String.fromCharCode(65+state.wanted*2+Number(choice.format === "window" ? !state.reversed : state.reversed))}</span>
        {pages.length > 0 && <button type="button" aria-keyshortcuts="G" data-detail-control=""
          onClick={() => state.contents(0)}>[ Inside ]</button>}
      </>}
    </nav>}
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
      <nav className={styles.arrows} aria-label="Records">
        <button type="button" aria-disabled={destination === 0} aria-label="Previous record" aria-keyshortcuts="ArrowLeft"
          onClick={() => state.go(state.selected-1)}><Arrow back /></button>
        <button type="button" aria-disabled={destination === catalogue.length-1} aria-label="Next record" aria-keyshortcuts="ArrowRight"
          onClick={() => state.go(state.selected+1)}><Arrow /></button>
      </nav>
    </div>
    <div className={styles.transport}>
      <p className={styles.waiting} role="status">Opening collection…</p>
      {state.kinetic && !sheet && <button type="button" className={styles.flip} data-detail-control="" aria-keyshortcuts="R"
        onClick={() => state.spin()}>[ Spin ]</button>}
      {state.room && <button type="button" className={styles.flip} data-detail-control="" aria-keyshortcuts="P"
        aria-label={available ? "Put on deck and open album in Apple Music" : undefined}
        onClick={() => state.put()}>[ {putLabel} ]</button>}
      {sheet && <button type="button" className={styles.flip} data-detail-control="" onClick={() => state.contents(-1)}>[ Close ]</button>}
      {state.room && !sheet && <button type="button" className={styles.flip} data-detail-control="" aria-keyshortcuts="F" onClick={() => state.flip()}>
        {state.kinetic ? "[ Flip ]" : <><span className={styles.sideB}>[ Flip sleeve ]</span><span className={styles.sideA}>[ Flip back ]</span></>}
      </button>}
      <button type="button" className={styles.inspect} onClick={() => state.inspect()}>
        <span className={styles.zoomIn}>[ View sleeve ]</span><span className={styles.zoomOut}>[ Put back ]</span>
      </button>
    </div>
    <span className={styles.sr} id="pressing-help">Use arrow keys, drag, or use your wheel to move between records. Enter opens the sleeve. {state.room && "F flips it over. P sets it on the turntable. "}{state.kinetic && "1, 2 and 3 select an LP. G opens or turns the printed pages. R spins the record. "}Escape goes back.</span>
  </dialog>;
}
