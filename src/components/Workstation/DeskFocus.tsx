import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import type { Group } from "three";
import type { Journey } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { actionProjection } from "./actionProjection";
import { SceneAction } from "./SceneAction";
import styles from "./sceneAction.module.css";

const origin = (): [number, number] => [0, 0];

export function DeskFocus({ room, framing, contact, visit, onFocus }: {
  room: RefObject<Group | null>;
  framing: RefObject<{ active: boolean; focused: boolean; zoom: number }>;
  contact: NonNullable<Journey["contact"]>;
  visit: NonNullable<Journey["visit"]>;
  onFocus: (focused: boolean, code?: boolean) => void;
}) {
  const tv = useRef<HTMLButtonElement>(null);
  const keys = useRef<HTMLButtonElement>(null);
  const sleeve = useRef<HTMLButtonElement>(null);
  const turntable = useRef<HTMLButtonElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const focusReturn = useRef<HTMLButtonElement | null>(null);
  const targets = useMemo(() => ({
    tv: actionProjection("CRT_Housing"),
    keys: actionProjection("Keyboard_Chassis", "Keyboard_Legends"),
    sleeve: actionProjection("RecordSleeve"),
    turntable: actionProjection("Chassis_UpperShell"),
  }), []);

  useEffect(() => {
    const exit = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === "Escape" && framing.current.focused && !rootScrollLock.active) onFocus(false);
    };
    const outside = (event: MouseEvent) => {
      if (!framing.current.focused || framing.current.zoom < 1 || rootScrollLock.active ||
        (event.target instanceof Element && event.target.closest("a, button, input, label, dialog"))) return;
      if (!targets.tv.contains(event.clientX, event.clientY)) onFocus(false);
    };
    const back = contact.back.current;
    window.addEventListener("keydown", exit);
    window.addEventListener("click", outside);
    return () => {
      if (back) back.hidden = true;
      window.removeEventListener("keydown", exit);
      window.removeEventListener("click", outside);
    };
  }, [contact, framing, onFocus, targets]);

  useFrame(({ camera, size }) => {
    const lens = framing.current;
    const scene = room.current;
    const visible = scene?.visible && !isCaseStudyActive();
    const available = !!visible && !rootScrollLock.active;
    const desk = available && lens.active && !lens.focused && lens.zoom === 0;
    const reading = available && contact.progress === 1 && !contact.exitView;
    const focused = !!visible && lens.focused && lens.active;
    if (scene && (desk || reading || focused)) targets.tv.project(scene, camera, size.width, size.height);
    if (scene && desk) {
      targets.keys.project(scene, camera, size.width, size.height);
      targets.sleeve.project(scene, camera, size.width, size.height);
      targets.turntable.project(scene, camera, size.width, size.height);
    }
    targets.tv.place(tv.current, desk);
    targets.tv.place(contact.back.current, reading);
    targets.keys.place(keys.current, desk);
    targets.sleeve.place(sleeve.current, desk);
    targets.turntable.place(turntable.current, desk);
    if (leave.current && leave.current.hidden === focused) {
      leave.current.hidden = !focused;
      if (focused && focusReturn.current) leave.current.focus({ preventScroll: true });
    }
    if (!lens.focused && lens.zoom === 0 && focusReturn.current) {
      if (desk && document.activeElement === document.body) focusReturn.current.focus({ preventScroll: true });
      focusReturn.current = null;
    }
  }, .65);

  function enter(button: HTMLButtonElement, code = false) {
    if (!framing.current.active || framing.current.zoom || rootScrollLock.active) return;
    focusReturn.current = button.matches(":focus-visible") ? button : null;
    onFocus(true, code);
  }

  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[3, 3]}>
    <SceneAction ref={tv} label="Use TV" hidden onClick={event => enter(event.currentTarget)} />
    <SceneAction ref={keys} label="Open code" hidden onClick={event => enter(event.currentTarget, true)} />
    <SceneAction ref={turntable} label="View CV" hidden tabIndex={-1} onClick={() => visit("cv")} />
    <SceneAction ref={sleeve} label="View CV" hidden onClick={() => visit("cv")} />
    <button ref={leave} className={styles.back} type="button" aria-label="Back to desk" aria-keyshortcuts="Escape" hidden
      onClick={() => onFocus(false)}>
      <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
        <path d="M7 3 2 8l5 5M2 8h12" />
      </svg>
      Back to desk
      <kbd>Esc</kbd>
    </button>
  </Html>;
}
