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
import { SceneAction } from "../Workstation/SceneAction";
import { cabinetAnchor } from "./cabinet";
import { attract, Direction, focusCue, release } from "./Direction";
import styles from "./wayfinding.module.css";

type Props = {
  room: RefObject<Group | null>;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number }>;
};

const origin = (): [number, number] => [0, 0];
const W = CONFIG.workstation.WAYFINDING;
const enterLabel = "View music cabinet";
const exitLabel = "Back to desk";
const hitArea = { "--range": W.RADIUS + "px", "--release": W.RELEASE_RADIUS + "px", "--touch": W.TOUCH_RADIUS + "px" } as CSSProperties;

export function Wayfinding({ room, framing }: Props) {
  const journey = useContext(SceneJourneyContext);
  const contact = journey?.contact;
  const motion = useFolioStudy()?.passage?.motion;
  const { loopProgressRef } = useHeroTransition();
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
  const pending = useRef<"enter" | "desk" | "cv" | "cabinet" | "home" | null>(null);

  function go(stage: "desk" | "cv" | "cabinet" | "home", keyboard: boolean) {
    if (!contact || rootScrollLock.active || isCaseStudyActive()) return;
    pending.current = keyboard ? stage : null;
    if (stage === "cabinet" || (stage === "desk" && contact.cabinet.ready)) {
      contact.cabinet.approach(stage === "cabinet");
      return;
    }
    journey?.visit?.(stage);
  }

  useEffect(() => {
    const cancel = () => { pending.current = null; };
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
      cancel();
      if ((event.key === "Home" || event.key === "End") && !event.altKey && !event.ctrlKey && !event.metaKey &&
        !event.shiftKey && !event.defaultPrevented && !event.isComposing && !rootScrollLock.active &&
        contact && journey?.visit && !isCaseStudyActive() && !document.querySelector("[data-loader-count]") &&
        !(event.target instanceof Element && event.target.closest("dialog, textarea, input, select, [contenteditable], [data-lenis-prevent]:not(.section-navigation)"))) {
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
    const visible = !!room.current?.visible && !rootScrollLock.active && !isCaseStudyActive() && !lens.focused && !lens.zoom &&
      !motion?.covered && motion?.phase !== "open" && !loopProgressRef.current;
    const desk = visible && lens.active && contact.progress === 0;
    const reading = visible && contact.progress === 1 && !contact.exitView && contact.messages?.current?.dataset.open !== "true";
    const resting = visible && contact.cabinet.ready;
    if (resting && room.current) {
      surfaces.paper.project(room.current, camera, size.width, size.height);
      surfaces.player.project(room.current, camera, size.width, size.height);
      if (player.current) {
        const action = contact.player.action;
        if (player.current.dataset.sceneAction !== action) {
          player.current.toggleAttribute("data-album", contact.player.hasAlbum);
          player.current.dataset.sceneAction = action;
          player.current.setAttribute("aria-label", action);
        }
      }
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
    if (home.current && home.current.hidden === desk) home.current.hidden = !desk;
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
    if (!pending.current || !visible) return;
    const links = contact.links.current;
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
      onClick={event => go("cv", !event.detail)}><span aria-hidden="true">[ CV ]</span></SceneAction>
    <SceneAction ref={player} data-cabinet-platter="" label="View my vinyl collection" aria-haspopup="dialog"
      className={styles.object} hidden onClick={event => contact?.player.activate(event.currentTarget, !event.detail)}><span aria-hidden="true" /></SceneAction>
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
    <button ref={home} type="button" className="keyboard-passage font-karla" hidden
      aria-keyshortcuts="Escape" onClick={() => go("home", true)}>Back to portfolio</button>
  </>, document.body)}</Html>;
}
