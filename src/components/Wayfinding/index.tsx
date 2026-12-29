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
const enterLabel = "View my CV";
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
  const pending = useRef<"desk" | "cv" | null>(null);

  function go(stage: "desk" | "cv", keyboard: boolean) {
    if (!contact || rootScrollLock.active || isCaseStudyActive()) return;
    pending.current = keyboard ? stage : null;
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
    });
    window.addEventListener("pointerdown", cancel, options);
    window.addEventListener("blur", cancel, { signal: controller.signal });
    window.addEventListener("wheel", cancel, { ...options, passive: true });
    window.addEventListener("keydown", event => {
      cancel();
      if (event.target instanceof HTMLElement && event.target.matches('[data-passage="studio"]') &&
        (event.key === "Enter" || event.key === " ")) pending.current = "desk";
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || rootScrollLock.active ||
        contact?.progress !== 1 || contact.exitView || isCaseStudyActive() ||
        contact.messages?.current?.dataset.open === "true") return;
      event.preventDefault();
      pending.current = "desk";
      journey?.visit?.("desk");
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
    const button = cue.current;
    const exit = back.current;
    if (button.hidden === desk) button.hidden = !desk;
    if (exit.hidden === reading) exit.hidden = !reading;
    if (desk && room.current) place(button, room.current, camera, size.width, size.height);
    if (reading) {
      const phone = portraitDesk(size.width, size.height);
      const x = size.width - Math.max((phone ? .09 : W.RETURN_EDGE) * size.width, phone ? 36 : W.RADIUS);
      const y = size.height * (phone ? W.TOUCH_RETURN_HEIGHT : W.RETURN_HEIGHT);
      const left = Math.round(x) + "px";
      const top = Math.round(y) + "px";
      if (exit.style.left !== left) exit.style.left = left;
      if (exit.style.top !== top) exit.style.top = top;
    }
    if (!pending.current || !visible) return;
    const links = contact.links.current;
    const target = pending.current === "desk" ? desk && button
      : reading && links && !links.hidden && !links.inert && links.querySelector<HTMLAnchorElement>("a[download]");
    if (target) {
      pending.current = null;
      target.focus({ preventScroll: true });
    }
  }, .7);

  return <Html calculatePosition={origin}>{createPortal(<>
    <SceneAction ref={cue} label={enterLabel} data-attached-caption="" className={styles.cue} data-cv-cue="c" style={hitArea}
      onFocus={focusCue} onPointerEnter={attract} onPointerMove={attract} onPointerLeave={release} onPointerCancel={release}
      hidden onClick={event => go("cv", !event.detail)}>
      <Direction label="CV" caption={enterLabel} />
    </SceneAction>
    <SceneAction ref={back} label={exitLabel} data-attached-caption="" className={styles.cue} data-desk-cue="" style={hitArea}
      onFocus={focusCue} onPointerEnter={attract} onPointerMove={attract} onPointerLeave={release} onPointerCancel={release} aria-keyshortcuts="Escape"
      hidden onClick={event => go("desk", !event.detail)}>
      <Direction label="Desk" caption={exitLabel} right />
    </SceneAction>
  </>, document.body)}</Html>;
}
