import { memo, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { SkateInput } from "@/lib/skate/input";
import type { SkateSession } from "@/lib/skate/session";
import styles from "./rideKeys.module.css";

type RideKeyProps = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  active?: boolean;
  row?: 0 | 1;
};

export function RideKey({ children, className, style, active, row = 1 }: RideKeyProps) {
  return <kbd className={className ? styles.key + " " + className : styles.key} style={style}
    data-row={row} data-active={active || undefined}>
    <span className={styles.face}>{children}</span>
  </kbd>;
}

const keys = [["W", "up"], ["A", "left"], ["S", "down"], ["D", "right"]] as const;

function observeKeys(update: () => void) {
  const controller = new AbortController();
  const options = { capture: true, passive: true, signal: controller.signal };
  window.addEventListener("keydown", update, options);
  window.addEventListener("keyup", update, options);
  window.addEventListener("blur", update, options);
  document.addEventListener("visibilitychange", update, options);
  return () => controller.abort();
}

function Steering({ input, pad, balancing }: { input: SkateInput; pad: boolean; balancing: boolean }) {
  const down = useSyncExternalStore(observeKeys,
    () => keys.map(([key, action]) => input.held(action) ? key : "").join(""), () => "");
  if (pad) return <div className={styles.sticks} aria-hidden={balancing || undefined}>
    <div><kbd>LS</kbd>{!balancing && <span>Ride</span>}</div>
    <div><kbd>RS</kbd>{!balancing && <span>Flick</span>}</div>
  </div>;
  return <div className={styles.wasd} aria-hidden="true">
    {keys.map(([key]) => <RideKey key={key} row={key === "W" ? 0 : 1} active={down.includes(key)}>{key}</RideKey>)}
  </div>;
}

function Mouse({ right = false }: { right?: boolean }) {
  return <svg viewBox="0 0 16 21" fill="none" stroke="currentColor" strokeWidth="1.5" role="img"
    aria-label={right ? "Right mouse button" : "Left mouse button"}>
    <rect x="1" y="1" width="14" height="19" rx="6.5" />
    <path d="M1 9h14M8 1v8" />
    <path d="M7 2v6H2Q2 2 7 2" transform={right ? "translate(16 0) scale(-1 1)" : undefined}
      stroke="none" fill="currentColor" />
  </svg>;
}

function Hint({ binding, children }: { binding: ReactNode; children: ReactNode }) {
  return <span className={styles.hint}><kbd>{binding}</kbd> {children}</span>;
}

function RideHints({ keyboard, pad }: { keyboard: boolean; pad: boolean }) {
  if (pad) return <>
    <Hint binding="RB">Crouch <span className={styles.extra}>/ pump</span></Hint>
    <Hint binding="LB">Brake <span className={styles.extra}>/ slide</span></Hint>
    <Hint binding="LT">Manual</Hint>
    <Hint binding="RT">Grind</Hint>
  </>;
  return <>
    <Hint binding="W/S">Ride <span className={styles.extra}>/ reverse</span></Hint>
    <Hint binding="A/D">Turn <span className={styles.extra}>/ spin</span></Hint>
    <Hint binding="Space">Crouch <span className={styles.extra}>/ pump</span></Hint>
    <div className={styles.actions}>
      <Hint binding={keyboard ? "K/I" : <Mouse />}>{keyboard ? "Pop" : "Flick"}</Hint>
      <Hint binding={keyboard ? "G" : <Mouse right />}>Grind</Hint>
    </div>
  </>;
}

function BalanceHints({ rail, pad, keyboard }: { rail: boolean; pad: boolean; keyboard: boolean }) {
  return <>
    {rail ? <Hint binding={<><span className={styles.tap}>Tap </span>{pad ? "LS ↔" : "A/D"}</>}>Exit rail</Hint>
      : <Hint binding={pad ? "LB" : "W+S"}>Set down</Hint>}
    <Hint binding={pad ? "RS" : keyboard ? "K/I" : <Mouse />}>Pop out</Hint>
  </>;
}

export const RideKeys = memo(function RideKeys({ run }: { run: SkateSession }) {
  const device = useSyncExternalStore(run.subscribe, () => {
    if (!run.started || run.paused || run.leaving) return null;
    return run.usingPad ? "pad" : run.usingKeyboard ? "keyboard" : "mouse";
  }, () => null);
  const balance = useSyncExternalStore(run.subscribe, () => run.game.balancing ? run.game.board.mode : null, () => null);
  if (!device) return null;
  const pad = device === "pad";
  const keyboard = device === "keyboard";
  return <div className={styles.controls} role="group" aria-label="Riding controls" data-keyboard={keyboard || undefined}>
    <div className={styles.cluster}>
      {balance ? <Hint binding={pad ? "LS ↕" : "W/S"}>Balance</Hint>
        : <Hint binding={pad ? "Tap LS ↑" : "Tap W"}>Push</Hint>}
      <Steering input={run.game.input} pad={pad} balancing={!!balance} />
    </div>
    <div className={styles.legend}>
      {balance ? <BalanceHints rail={balance === "grind"} pad={pad} keyboard={keyboard} />
        : <RideHints pad={pad} keyboard={keyboard} />}
    </div>
  </div>;
});
