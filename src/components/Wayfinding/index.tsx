import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useContext, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Group } from "three";
import { CONFIG } from "@/config/constants";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { portraitDesk } from "@/lib/mobileComposition";
import { rootScrollLock, subscribeRootScrollLock } from "@/lib/rootScrollLock";
import { actionProjection } from "../Workstation/actionProjection";
import command from "../Workstation/action.module.css";
import { SceneAction } from "../Workstation/SceneAction";
import { cabinetAnchor } from "./cabinet";
import { crossingFocus, tabCrossing, type Crossing } from "./keyboard";
import { attract, Direction, focusCue, release } from "./Direction";
import styles from "./wayfinding.module.css";

type Props = {
  room: RefObject<Group | null>;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number; controls: boolean }>;
  onPortfolio?: (keyboard: boolean) => void;
};

const origin = (): [number, number] => [0, 0];
const W = CONFIG.workstation.WAYFINDING;
const enterLabel = "View music cabinet";
const exitLabel = "Back to desk";
const hitArea = { "--range": W.RADIUS + "px", "--release": W.RELEASE_RADIUS + "px", "--touch": W.TOUCH_RADIUS + "px" } as CSSProperties;

export function Wayfinding({ room, framing, onPortfolio }: Props) {
  const journey = useContext(SceneJourneyContext);
  const contact = journey?.contact;
  const motion = useFolioStudy()?.passage?.motion;
  const { loopProgressRef, revealProgressRef } = useHeroTransition();
  const cue = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [place] = useState(cabinetAnchor);
  const paper = useRef<HTMLButtonElement>(null);
  const player = useRef<HTMLButtonElement>(null);
  const home = useRef<HTMLButtonElement>(null);
  const [surfaces] = useState(() => ({
    paper: actionProjection("ContactSheet"),
    player: actionProjection("Chassis_UpperShell"),
  }));
  const pending = useRef<"enter" | "desk" | "cv" | "cabinet" | "home" | Crossing | null>(null);

  function go(stage: "desk" | "cv" | "cabinet" | "home", keyboard: boolean) {
    if (!contact || rootScrollLock.active || isCaseStudyActive()) return;
    pending.current = keyboard ? stage : null;
    if (stage === "home" && onPortfolio) {
      onPortfolio(keyboard);
      return;
    }
    if (stage === "cabinet" || (stage === "desk" && contact.cabinet.ready)) {
      contact.cabinet.approach(stage === "cabinet");
      return;
    }
    journey?.visit?.(stage);
  }

  useEffect(() => {
    const cancel = () => { pending.current = null; };
    const cross = (route: Crossing) => {
      if (!contact || !journey?.visit) return;
      pending.current = route;
      const { from, to } = route;
      if (to === "cabinet") {
        contact.cabinet.approach(true);
        if (from === "cv") journey.visit("desk");
      } else if (from === "cabinet" && to === "desk") contact.cabinet.approach(false);
      else journey.visit(to);
    };
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    const unsubscribe = subscribeRootScrollLock(() => {
      if (!rootScrollLock.active) return;
      cancel();
      if (cue.current) cue.current.hidden = true;
      if (back.current) back.current.hidden = true;
      if (home.current) home.current.hidden = true;
    });
    window.addEventListener("pointerdown", cancel, options);
    window.addEventListener("blur", cancel, { signal: controller.signal });
    window.addEventListener("wheel", cancel, { ...options, passive: true });
    window.addEventListener("keydown", event => {
      if (["Shift", "Control", "Meta", "Alt"].includes(event.key)) return;
      if (!event.defaultPrevented && !event.isComposing && !event.metaKey && !event.ctrlKey &&
        contact && journey?.visit && !isCaseStudyActive() && !rootScrollLock.active && !contact.exitView &&
        contact.messages?.current?.dataset.open !== "true" && event.target instanceof HTMLElement &&
        !event.target.closest("dialog, [data-deck-player]")) {
        const flight = pending.current;
        if (flight && typeof flight === "object" && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          return;
        }
        if (flight && typeof flight === "object" && (event.key === "Tab" || event.key === "Escape")) {
          event.preventDefault();
          if (event.repeat) return;
          if (event.key === "Tab" && event.shiftKey === flight.reverse) flight.offset++;
          else if (event.key === "Tab" && flight.offset) flight.offset--;
          else cross({ from: flight.to, to: flight.from, reverse: !flight.reverse, offset: 0 });
          return;
        }
        if (event.key === "Tab" && (event.target.hasAttribute("data-enter-desk") ||
          event.target.hasAttribute("data-cv-document") || contact.cabinet.ready || cue.current?.hidden === false)) {
          const route = tabCrossing(event.target, event.shiftKey, contact.cabinet.ready);
          if (route) {
            event.preventDefault();
            cross(route);
            return;
          }
        }
      }
      cancel();
      if ((event.key === "Home" || event.key === "End") && !event.altKey && !event.ctrlKey && !event.metaKey &&
        !event.shiftKey && !event.defaultPrevented && !event.isComposing && !rootScrollLock.active &&
        contact && journey?.visit && !isCaseStudyActive() && !document.querySelector("[data-loader-count]") &&
        !(event.target instanceof Element && event.target.closest("dialog, textarea, input, select, [contenteditable], [data-cv-pages], [data-lenis-prevent]:not(.section-navigation)"))) {
        event.preventDefault();
        pending.current = event.key === "Home" ? "home" : "cv";
        journey.visit(pending.current, true);
        return;
      }
      if (event.target instanceof HTMLElement && (event.key === "Enter" || event.key === " ")) {
        if (event.target.matches('[data-passage="studio"], [data-enter-desk]')) pending.current = "enter";
        if (event.target.hasAttribute("data-desk-paper")) pending.current = "cv";
      }
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || rootScrollLock.active ||
        !contact || (event.target instanceof Element && event.target.closest("[data-deck-player]")) ||
        contact.exitView || isCaseStudyActive() ||
        contact.messages?.current?.dataset.open === "true") return;
      if (cue.current && !cue.current.hidden) {
        if (document.querySelector("[role=tooltip][data-open][data-pointer]")) return;
        event.preventDefault();
        pending.current = "home";
        journey?.visit?.("home");
        return;
      }
      if (contact.progress !== 1 && !contact.cabinet.ready) return;
      event.preventDefault();
      pending.current = "desk";
      if (contact.cabinet.ready) contact.cabinet.approach(false);
      else journey?.visit?.("desk");
    }, options);
    return () => {
      unsubscribe();
      controller.abort();
    };
  }, [contact, journey]);

  useFrame(({ camera, size }) => {
    if (!contact || !cue.current || !back.current) return;
    const lens = framing.current;
    const available = !!room.current?.visible && !rootScrollLock.active && !isCaseStudyActive() &&
      !motion?.covered && motion?.phase !== "open" && !loopProgressRef.current;
    const visible = available && !lens.focused && !lens.zoom;
    const desk = visible && lens.active && contact.progress === 0;
    const showHome = desk || (!!onPortfolio && available && lens.active && lens.focused && !lens.controls);
    const reading = visible && contact.progress === 1 && !contact.exitView && contact.messages?.current?.dataset.open !== "true";
    const resting = visible && contact.cabinet.ready;
    if (resting && room.current) {
      surfaces.paper.project(room.current, camera, size.width, size.height);
      surfaces.player.project(room.current, camera, size.width, size.height);
      for (const [box, anchor] of [[paper.current, surfaces.paper.anchor], [player.current, surfaces.player.anchor]] as const) {
        if (!box || !anchor.width || !anchor.height) continue;
        const counter = 100 / (anchor.width * size.width) + " " + 100 / (anchor.height * size.height);
        if (box.style.getPropertyValue("--inverse") !== counter) box.style.setProperty("--inverse", counter);
      }
    }
    surfaces.paper.place(paper.current, resting);
    surfaces.player.place(player.current, resting);
    const button = cue.current;
    const exit = back.current;
    if (button.hidden === desk) button.hidden = !desk;
    if (home.current && home.current.hidden === showHome) home.current.hidden = !showHome;
    if (exit.hidden === (reading || resting)) exit.hidden = !reading && !resting;
    if (desk && room.current) place(button, room.current, camera, size.width, size.height);
    if (reading || resting) {
      const phone = portraitDesk(size.width, size.height);
      const x = size.width - Math.max((phone ? .09 : W.RETURN_EDGE) * size.width, phone ? 36 : W.RADIUS);
      const shot = CONFIG.workstation.CABINET_VIEW;
      const returnY = shot.PHONE.back;
      const y = size.height * (phone && resting ? returnY : phone ? W.TOUCH_RETURN_HEIGHT : W.RETURN_HEIGHT);
      const left = Math.round(x) + "px";
      const top = Math.round(y) + "px";
      if (exit.style.left !== left) exit.style.left = left;
      if (exit.style.top !== top) exit.style.top = top;
    }
    if (pending.current === "home") {
      if (!lens.active && window.scrollY < 1) {
        const start = document.querySelector<HTMLElement>(".section-navigation summary");
        start?.focus({ preventScroll: true });
        if (start && start === document.activeElement) pending.current = null;
      }
      return;
    }
    if (!pending.current) return;
    const links = contact.links.current;
    if (typeof pending.current === "object") {
      const flight = pending.current;
      const ready = flight.to === "bio" ? revealProgressRef.current < CONFIG.workstation.BROWSER_REVEAL_START
        : flight.to === "desk" ? desk : flight.to === "cabinet" ? resting
        : reading && links && !links.hidden && !links.inert;
      if (ready) {
        const target = crossingFocus(flight, links);
        target?.focus({ preventScroll: true });
        if (target && document.activeElement === target) pending.current = null;
      }
      return;
    }
    if (!visible) return;
    const target = pending.current === "enter" ? desk && document.querySelector<HTMLButtonElement>('[data-scene-item="screen"]:not([hidden])')
      : pending.current === "desk" ? desk && button
      : pending.current === "cabinet" ? resting && paper.current
      : reading && links && !links.hidden && !links.inert && links.querySelector<HTMLAnchorElement>("[data-cv-document]");
    if (target) {
      pending.current = null;
      target.focus({ preventScroll: true });
    }
  }, .7);

  return <Html calculatePosition={origin}>{createPortal(<>
    <SceneAction ref={paper} data-cabinet-paper="" label="View my CV" className={styles.object} hidden
      onClick={event => go("cv", !event.detail)}><span data-focus-anchor="" aria-hidden="true">[ CV ]</span></SceneAction>
    <SceneAction ref={node => {
      player.current = node;
      contact?.player.attachCabinet(node);
    }} item="cabinetPlayer" data-cabinet-platter="" label={contact?.player.action ?? "Select vinyl to play"} aria-haspopup="dialog"
      className={styles.object} hidden onClick={event => contact?.player.activate(event.currentTarget, !event.detail)} />
    <SceneAction ref={cue} label={enterLabel} data-attached-caption="" className={styles.cue} data-cv-cue="c" style={hitArea}
      onFocus={focusCue} onPointerEnter={attract} onPointerMove={attract} onPointerLeave={release} onPointerCancel={release}
      hidden onClick={event => go("cabinet", !event.detail)}>
      <Direction label="Cabinet" caption={enterLabel} />
    </SceneAction>
    <SceneAction ref={back} label={exitLabel} data-attached-caption="" className={styles.cue} data-desk-cue="" style={hitArea}
      onFocus={focusCue} onPointerEnter={attract} onPointerMove={attract} onPointerLeave={release} onPointerCancel={release} aria-keyshortcuts="Escape"
      hidden onClick={event => go("desk", !event.detail)}>
      <Direction label="Desk" caption={exitLabel} right />
    </SceneAction>
    <button ref={home} type="button" className={onPortfolio ? `${command.action} ${styles.portfolio}` : "keyboard-passage font-karla"}
      data-studio-return="" hidden aria-label="Back to portfolio" aria-keyshortcuts={onPortfolio ? undefined : "Escape"}
      onClick={event => go("home", !onPortfolio || !event.detail)}>
      {onPortfolio ? <span className={command.bracket}>
        <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M8 14V2M2.5 7.5 8 2l5.5 5.5" />
        </svg>
        Portfolio
      </span> : "Back to portfolio"}
    </button>
  </>, document.body)}</Html>;
}
