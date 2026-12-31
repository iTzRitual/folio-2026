import { useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { SkateSession } from "@/lib/skate/session";
import { useInputMode } from "@/hooks/useInputMode";
import action from "@/components/Workstation/action.module.css";
import { Guide, QuickTricks } from "./Guide";
import { RideKey, RideKeys } from "./RideKeys";
import { FlickPad } from "./FlickPad";
import type { PointerTrail } from "./PointerTrail";
import styles from "./skate.module.css";

const format = new Intl.NumberFormat("en-US");
const touchKeys = [
  ["manual", "Manual"], ["grind", "Grind"], ["crouch", "Crouch"],
] as const;

function Touch({ run }: { run: SkateSession }) {
  const { input } = run.game;
  const pointer = useRef<number>(undefined);
  function steer(e: PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = 2 * (e.clientX - rect.left) / rect.width - 1;
    const z = 2 * (e.clientY - rect.top) / rect.height - 1;
    input.stick(Math.abs(x) < .14 ? 0 : x, Math.abs(z) < .14 ? 0 : z);
    const reach = 33 / Math.max(1, Math.hypot(x, z));
    e.currentTarget.style.setProperty("--x", x * reach + "%");
    e.currentTarget.style.setProperty("--z", z * reach + "%");
  }
  return <div className={styles.touch} onPointerDownCapture={() => run.selectDevice("pointer")}>
    <button tabIndex={-1} className={styles.stick} aria-label="Steer" onPointerDown={e => {
      if (pointer.current !== undefined) return;
      pointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      steer(e);
    }} onPointerMove={steer} onLostPointerCapture={e => {
      if (pointer.current !== e.pointerId) return;
      pointer.current = undefined;
      input.stick(0, 0);
      e.currentTarget.removeAttribute("style");
    }} />
    <div>{touchKeys.map(([action, name]) =>
      <button tabIndex={-1} key={action} onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        input.set(action, true);
      }} onLostPointerCapture={() => input.set(action, false)}>
        <span className={styles.touchLabel}>{name}</span>
      </button>)}
      <span className={styles.swipe}>Swipe <FlickIcon /></span>
    </div>
  </div>;
}

function FlickIcon() {
  return <svg viewBox="0 0 30 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    width="30" height="24" strokeWidth="2" aria-hidden="true">
    <path d="M15 18V4m-4 4 4-4 4 4M8 15 3 10m0 4v-4h4m15 5 5-5m0 4v-4h-4"/>
    <circle cx="15" cy="19" r="2" fill="currentColor"/>
  </svg>;
}

function BalanceGauge({ run }: { run: SkateSession }) {
  return <svg ref={node => run.attachGauge(node)} className={styles.gauge} viewBox="0 0 42 138" role="meter"
    aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0} aria-label="Balance. Tap up or down to center the deck.">
    <rect x="13" y="17" width="16" height="104" rx="8" fill="#100e14" stroke="#fffdf166" />
    <path d="M21 25V113" stroke="#fffdf1" strokeWidth="2" strokeOpacity=".6" />
    <path d="M21 25V36M21 102V113" stroke="#ff553f" strokeWidth="6" strokeLinecap="round" />
    <path d="M16 50H26M16 88H26" stroke="#fffdf1" strokeWidth="1.5" />
    <path d="M4 69H38" stroke="#100e14" strokeWidth="6" />
    <path d="M4 69H38" stroke="var(--acid)" strokeWidth="2" />
    <path d="M16 10L21 5 26 10M16 128L21 133 26 128" fill="none" stroke="#fffdf1" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" />
    <g>
      <path d="M6 63Q9 66 13 66H29Q33 66 36 63L38 68Q34 72 29 72H13Q8 72 4 68Z"
        stroke="#100e14" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="13" cy="74" r="2.6" stroke="#100e14" strokeWidth="1.5" />
      <circle cx="29" cy="74" r="2.6" stroke="#100e14" strokeWidth="1.5" />
    </g>
  </svg>;
}

function Camera({ run, touch }: { run: SkateSession; touch: boolean }) {
  const title = run.focused ? "Desk view" : "Zoom CRT";
  return <button type="button" className={`${action.action} ${styles.camera}`}
    aria-label={title} aria-keyshortcuts="C" onClick={run.toggleFocus} aria-pressed={run.focused}>
    <span className={action.bracket}>
      {touch ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M2 7h5l2-3h6l2 3h5v13H2z" /><circle cx="12" cy="13" r="4" />
      </svg> : run.usingPad ? <kbd className={styles.padKey}>R3</kbd> : <RideKey active={run.focused}>C</RideKey>}
      {title}
    </span>
  </button>;
}

function RunActions({ run, touch }: { run: SkateSession; touch: boolean }) {
  const { usingPad: pad, game } = run;
  const marked = !!game.checkpoint;
  function press(key: "reset" | "swap") {
    game.input.set(key, true);
    game.input.set(key, false);
  }
  return <div className={styles.run}>
    <button type="button" className={action.action} aria-pressed={marked} aria-keyshortcuts="F" onClick={run.toggleMarker}>
      <span className={action.bracket}>
        {!touch && <kbd>{pad ? "L3" : "F"}</kbd>}
        {marked ? "Clear marker" : "Set marker"}
      </span>
    </button>
    <button type="button" className={action.action} aria-keyshortcuts="R" onClick={() => press("reset")}>
      <span className={action.bracket}>
        {!touch && <kbd>{pad ? "View" : "R"}</kbd>}
        Retry
      </span>
    </button>
    <button type="button" className={action.action} aria-keyshortcuts="Shift" onClick={() => press("swap")}>
      <span className={action.bracket}>
        {!touch && <kbd>{pad ? "Y / △" : "Shift"}</kbd>}
        Swap ends
      </span>
    </button>
  </div>;
}

function ExitActions({ run, touch }: { run: SkateSession; touch: boolean }) {
  return <div className={styles.session}>
    <button type="button" className={action.action} aria-label="Exit fingerboard" aria-keyshortcuts="Escape" onClick={run.leave}>
      <span className={action.bracket}>
        <svg viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
          <path d="M3 3l10 10M13 3 3 13" />
        </svg>
        {!touch && !run.usingPad && <kbd>Esc</kbd>}
      </span>
    </button>
    {run.audio && <button type="button" className={action.action} aria-label={run.muted ? "Enable sound" : "Mute sound"} onClick={run.toggleMute}>
      <span className={action.bracket}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 7h3l5-4v14l-5-4H2Z" />
          <path d={run.muted ? "m13 8 5 5m0-5-5 5" : "M13 7q3 3 0 6M16 4q6 6 0 12"} />
        </svg>
      </span>
    </button>}
  </div>;
}

export function SkateHud({ run, trail }: { run: SkateSession; trail: PointerTrail }) {
  const play = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [host] = useState(() => document.querySelector<HTMLDialogElement>("dialog[data-music-host][open]"));
  useSyncExternalStore(run.subscribe, run.snapshot, run.snapshot);
  useLayoutEffect(() => {
    const node = host ?? dialog.current!;
    if (host) {
      host.removeAttribute("open");
      host.setAttribute("aria-label", "Fingerboard");
    }
    const cancel = (event: Event) => { event.preventDefault(); run.leave(); };
    node.addEventListener("cancel", cancel);
    node.showModal();
    node.focus({ preventScroll: true });
    return () => {
      node.removeEventListener("cancel", cancel);
      node.close();
      if (host) {
        host.setAttribute("aria-label", "Album player");
        host.toggleAttribute("open", !!host.querySelector("[data-deck-player]"));
      }
    };
  }, [host, run]);
  const { score, paused, leaving, started, focused } = run;
  const touch = useInputMode() === "coarse" && !run.usingKeyboard && !run.usingPad;
  const riding = started && !paused && !leaving;
  useLayoutEffect(() => {
    if (!riding) return;
    const active = document.activeElement;
    if (active === document.body || active === (host ?? dialog.current)) play.current?.focus({ preventScroll: true });
  }, [host, riding]);
  const content = <>
    {riding && <FlickPad ref={play} run={run} trail={trail} />}
    <div className={styles.announcer} role="status">
      Session {format.format(score.total)} · Best combo {format.format(score.best.score)}
      {paused && score.best.line && <> · {score.best.line}</>}
      {!paused && score.count > 0 && <> · {score.tricks.slice(-3).join(" + ")} · ×{score.multiplier}</>}
      {!paused && score.status === "bail" && " · Bail"}
      {!paused && score.status === "record" && " · New best"}
      {run.message && " · " + run.message}
    </div>
    {!paused && !leaving && <nav className={styles.controls} aria-label="Fingerboard controls"
      data-touch={touch || undefined} data-zoomed={focused || undefined} onClick={event => {
        if (event.detail) run.selectDevice("pointer");
        if (!run.paused && !run.leaving) play.current?.focus({ preventScroll: true });
      }}>
      <ExitActions run={run} touch={touch} />
      {riding && <>
        <Camera run={run} touch={touch} />
        <RunActions run={run} touch={touch} />
        {!touch && <div className={styles.steering}><RideKeys run={run} /></div>}
        <QuickTricks run={run} />
      </>}
    </nav>}
    {riding && <>
      {run.game.balancing && <BalanceGauge run={run} />}
      {!focused && <svg ref={node => run.attachPointer(node)} className={styles.pointer} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 2 17 10 5 18l3-8Z" />
      </svg>}
      {touch && <Touch run={run} />}
    </>}
    {paused && <Guide run={run} />}
  </>;
  const attributes = { className: styles.hud, "data-lenis-prevent": "", "data-leaving": leaving || undefined };
  if (host) return createPortal(<div {...attributes}>{content}</div>, host);
  return <dialog ref={dialog} aria-label="Fingerboard" {...attributes}>{content}</dialog>;
}
