import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { CONFIG } from "@/config/constants";
import { useFolioStudy } from "@/context/FolioStudyContext";
import type { Journey } from "@/context/SceneJourneyContext";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { actionProjection } from "./actionProjection";
import { SceneAction } from "./SceneAction";
import action from "@/components/Workstation/action.module.css";
import styles from "./sceneAction.module.css";

const origin = (): [number, number] => [0, 0];

type FocusProps = {
  framing: RefObject<{ active: boolean; focused: boolean; controls: boolean; zoom: number; height: number }>;
  onFocus: (focused: boolean, code?: boolean, controls?: boolean) => void;
  panel: boolean;
  onDesktop: () => void;
  onPanel: (open: boolean) => void;
  onResize: (height: number) => void;
};

function FocusTools({ framing, onFocus, panel, onPanel, onResize, onDesktop }: FocusProps) {
  const [debug] = useState(() => new URLSearchParams(location.search).get("crt") === "debug");
  const [height, setHeight] = useState(() => framing.current.height * 100);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!debug) return;
    let id = 0;
    let moved = false;
    const deadline = performance.now() + 30000;
    function open() {
      const spacer = document.querySelector<HTMLElement>("[data-record-distance]");
      if (spacer && document.querySelector('.js-only-app[data-renderer-status="ready"]') && !document.querySelector("[data-loader-count]")) {
        if (!moved) {
          window.scrollTo({ top: spacer.offsetTop - innerHeight, behavior: "instant" });
          moved = true;
        } else if (framing.current.active) {
          onFocus(true);
          return;
        }
      }
      if (performance.now() < deadline) id = requestAnimationFrame(open);
    }
    open();
    return () => cancelAnimationFrame(id);
  }, [debug, framing, onFocus]);

  function resize(value: number) {
    if (!framing.current.focused) onFocus(true);
    onResize(value / 100);
    setHeight(value);
  }

  return <>
    <button type="button" className={`${action.action} ${styles.controls}`} aria-pressed={panel} onClick={() => onPanel(!panel)}>
      <span className={action.bracket}>{panel ? "Use TV" : "Use controls"}</span>
    </button>
    {debug && <div className={styles.tuner} data-lenis-prevent="">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>CRT / {height}% {expanded ? "−" : "+"}</button>
      {expanded && <>
        <input aria-label="Screen height" type="range" min="60" max="100" value={height} onChange={event => resize(event.currentTarget.valueAsNumber)} />
        <div>{[76, CONFIG.workstation.TV_FOCUS.SCREEN_HEIGHT * 100, 98].map((value, i) =>
          <button type="button" key={value} aria-pressed={!panel && height === value} onClick={() => resize(value)}>{"ABC"[i]} {value}</button>)}</div>
        <div><button type="button" onClick={onDesktop}>Use TV</button>
          <button type="button" onClick={() => onFocus(true, true)}>Open code</button></div>
      </>}
    </div>}
  </>;
}

export function DeskFocus({ room, framing, contact, visit, onFocus, desktopHost, panelHost, ...tools }: FocusProps & {
  room: RefObject<Group | null>;
  desktopHost: RefObject<HTMLDivElement | null>;
  panelHost: RefObject<HTMLDivElement | null>;
  contact: NonNullable<Journey["contact"]>;
  visit: NonNullable<Journey["visit"]>;
}) {
  const tv = useRef<HTMLButtonElement>(null);
  const passage = useFolioStudy()?.passage;
  const controlsButton = useRef<HTMLButtonElement>(null);
  const keys = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLButtonElement>(null);
  const turntable = useRef<HTMLButtonElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const focusReturn = useRef<HTMLButtonElement | null>(null);
  const targets = useMemo(() => ({
    controls: actionProjection("CRT_ControlPanel"),
    tv: actionProjection("CRT_Housing"),
    desk: actionProjection("Desk_Tabletop", "CRT_Housing", "Keyboard_Chassis"),
    keys: actionProjection("Keyboard_Chassis", "Keyboard_Legends"),
    sheet: actionProjection("ContactSheet"),
    turntable: actionProjection("Chassis_UpperShell"),
  }), []);

  useEffect(() => {
    const exit = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && event.key === "Escape" && framing.current.focused && !rootScrollLock.active) onFocus(false);
    };
    const outside = (event: MouseEvent) => {
      if (!framing.current.focused || framing.current.zoom < 1 || rootScrollLock.active ||
        (event.target instanceof Element && event.target.closest("a, button, input, select, label, dialog, [data-lenis-prevent]"))) return;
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
    const available = !!visible && !rootScrollLock.active && !passage?.motion.covered;
    const desk = available && lens.active && !lens.focused && lens.zoom === 0;
    const reading = available && contact.progress === 1 && !contact.exitView;
    const focused = !!visible && lens.focused && lens.active;
    if (scene && (desk || focused)) targets.tv.project(scene, camera, size.width, size.height);
    if (scene && reading) targets.desk.project(scene, camera, size.width, size.height);
    if (scene && desk) {
      targets.controls.project(scene, camera, size.width, size.height);
      targets.keys.project(scene, camera, size.width, size.height);
      targets.sheet.project(scene, camera, size.width, size.height);
      targets.turntable.project(scene, camera, size.width, size.height);
    }
    targets.controls.place(controlsButton.current, desk);
    targets.tv.place(tv.current, desk);
    targets.desk.place(contact.back.current, reading);
    targets.keys.place(keys.current, desk);
    targets.sheet.place(sheet.current, desk);
    targets.turntable.place(turntable.current, desk);
    const hideDock = !focused || lens.controls;
    const hidePanel = !focused || !lens.controls;
    if (desktopHost.current?.hidden !== hideDock) desktopHost.current?.toggleAttribute("hidden", hideDock);
    if (panelHost.current?.hidden !== hidePanel) panelHost.current?.toggleAttribute("hidden", hidePanel);
    if (leave.current && leave.current.hidden === focused) {
      leave.current.hidden = !focused;
      if (focused && focusReturn.current) leave.current.focus({ preventScroll: true });
    }
    if (!lens.focused && lens.zoom === 0 && focusReturn.current) {
      const active = document.activeElement;
      if (desk && (active === document.body || active?.closest("[hidden]"))) focusReturn.current.focus({ preventScroll: true });
      focusReturn.current = null;
    }
  }, .65);

  function enter(button: HTMLButtonElement, code = false, controls = false) {
    if (!framing.current.active || framing.current.zoom || rootScrollLock.active) return;
    focusReturn.current = button;
    onFocus(true, code, controls);
  }

  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[3, 3]}>
    <SceneAction ref={tv} item="screen" label="Use TV" hidden onClick={event => enter(event.currentTarget)} />
    <SceneAction ref={controlsButton} item="panel" label="Use controls" hidden onClick={event => enter(event.currentTarget, false, true)} />
    <SceneAction ref={keys} item="keyboard" label="Open code" hidden onClick={event => enter(event.currentTarget, true)} />
    <SceneAction ref={sheet} data-desk-paper="" label="View CV" hidden onClick={() => visit("cv")} />
    <SceneAction ref={node => {
      turntable.current = node;
      contact.player.attachDesk(node);
    }} item="player" label={contact.player.action} aria-haspopup="dialog" hidden
      onClick={event => contact.player.activate(event.currentTarget, !event.detail)} />
    <button ref={leave} className={`${action.action} ${styles.back}`} type="button" aria-label="Back to desk" aria-keyshortcuts="Escape" hidden
      onClick={() => onFocus(false)}>
      <span className={action.bracket}>
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
          <path d="M7 3 2 8l5 5M2 8h12" />
        </svg>
        Back to desk
        <kbd>Esc</kbd>
      </span>
    </button>
    <div ref={desktopHost} hidden />
    <FocusTools framing={framing} onFocus={onFocus} {...tools} />
    <div ref={panelHost} hidden />
  </Html>;
}
