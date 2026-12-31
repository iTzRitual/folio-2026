import { useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { SkateSession } from "@/lib/skate/session";
import { Guide } from "./Guide";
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
      }} onLostPointerCapture={() => input.set(action, false)}>{name}</button>)}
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

function Hints({ run }: { run: SkateSession }) {
  const { usingPad: pad, usingKeyboard: keyboard, game } = run;
  const marked = !!game.checkpoint;
  if (game.balancing) return <div className={styles.keys} data-keyboard={keyboard || undefined}>
    <span><kbd>{pad ? "LS ↑ ↓" : "W S"}</kbd> Balance</span>
    {game.board.mode === "grind"
      ? <span><kbd>{pad ? "Tap LS ← →" : "Tap A / D"}</kbd> Exit rail</span>
      : <span><kbd>{pad ? "LB" : "W + S"}</kbd> Set down</span>}
    <span className={styles.drawHint}>{keyboard ? "K / I" : <>{pad ? "RS" : "LMB"} <FlickIcon /></>} Pop out</span>
  </div>;
  return <div className={styles.keys} data-pad={pad || undefined} data-keyboard={keyboard || undefined}>
    {pad ? <>
      <span><kbd>LS</kbd> Ride / push</span><span className={styles.drawHint}>RS <FlickIcon /> Flick</span>
      <span><kbd>RT</kbd> Grind</span><span><kbd>LT</kbd> Manual</span>
      <span><kbd>RB</kbd> Crouch / pump</span><span><kbd>LB</kbd> Brake</span>
      <span><kbd>L3</kbd> {marked ? "Clear" : "Marker"}</span><span><kbd>View</kbd> Retry</span>
    </> : <>
      <span><kbd>W S</kbd> Ride</span><span><kbd>Tap W</kbd> Push</span><span><kbd>A D</kbd> Turn / spin</span>
      <span><kbd>Space</kbd> Crouch / pump</span><span><kbd>F</kbd> {marked ? "Clear" : "Marker"}</span>
      <span><kbd>R</kbd> Retry</span>
      <span className={styles.drawHint}>{keyboard ? "K / I Pop · J / L Flip · U / O Shove · G Grind" : <>LMB <FlickIcon /> Flick</>}</span>
    </>}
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
  const { score, usingPad: pad, paused, leaving, started, focused } = run;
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
    {!paused && <div className={styles.controls}>
      {riding && <Hints run={run} />}
      <nav aria-label="Fingerboard controls" onClick={event => {
        if (!event.detail) return;
        run.selectDevice("pointer");
        if (!run.paused && !run.leaving) play.current?.focus({ preventScroll: true });
      }}>
        <button disabled={!started} onClick={() => {
          run.game.input.set("swap", true);
          run.game.input.set("swap", false);
        }}>Swap ends <kbd>{pad ? "Y / △" : "Shift"}</kbd></button>
        <button onClick={run.toggleFocus} disabled={!started} aria-pressed={focused}>{focused ? "Desk view" : "Zoom CRT"} <kbd>{pad ? "R3" : "C"}</kbd></button>
        <button onClick={run.togglePause}>Tricks <kbd>{pad ? "Menu" : "P"}</kbd></button>
        {run.audio && <button aria-label={run.muted ? "Enable sound" : "Mute sound"} onClick={run.toggleMute}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 7h3l5-4v14l-5-4H2Z" />
            <path d={run.muted ? "m13 8 5 5m0-5-5 5" : "M13 7q3 3 0 6M16 4q5 6 0 12"} />
          </svg>
        </button>}
        <button onClick={run.leave}>Exit {!pad && <kbd>Esc</kbd>}</button>
      </nav>
    </div>}
    {riding && <>
      {run.game.balancing && <BalanceGauge run={run} />}
      {!focused && <svg ref={node => run.attachPointer(node)} className={styles.pointer} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 2 17 10 5 18l3-8Z" />
      </svg>}
      {!pad && <Touch run={run} />}
    </>}
    {paused && <Guide run={run} />}
  </>;
  const attributes = { className: styles.hud, "data-lenis-prevent": "", "data-leaving": leaving || undefined };
  if (host) return createPortal(<div {...attributes}>{content}</div>, host);
  return <dialog ref={dialog} aria-label="Fingerboard" {...attributes}>{content}</dialog>;
}
