import { memo, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { SkateInput } from "@/lib/skate/input";
import type { SkateSession } from "@/lib/skate/session";
import styles from "./rideKeys.module.css";

type RideKeyProps = {
  children: string;
  pad?: boolean;
  active?: boolean;
  row?: 0 | 1;
  style?: CSSProperties;
};

export function RideKey({ children, pad, active, row = 1, style }: RideKeyProps) {
  const shape = pad ? /^[LR][S3]$/.test(children) ? "stick" : "button" : "key";
  const wide = children.length > 2;
  return <kbd className={styles.key} style={style} data-shape={shape} data-wide={wide || undefined}
    data-row={row} data-active={active || undefined}>
    <span className={styles.face}>{children}</span>
  </kbd>;
}

export function MouseButton({ right = false }: { right?: boolean }) {
  return <svg className={styles.mouse} viewBox="0 0 16 21" fill="none" stroke="currentColor" strokeWidth="1.5" role="img"
    aria-label={right ? "Right mouse button" : "Left mouse button"}>
    <rect x="1" y="1" width="14" height="19" rx="6.5" />
    <path d="M1 9h14M8 1v8" />
    <path d="M7 2v6H2Q2 2 7 2" transform={right ? "translate(16 0) scale(-1 1)" : undefined}
      stroke="none" fill="currentColor" />
  </svg>;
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

function Steering({ input }: { input: SkateInput }) {
  const down = useSyncExternalStore(observeKeys,
    () => keys.map(([key, action]) => input.held(action) ? key : "").join(""), () => "");
  return <div className={styles.wasd} aria-hidden="true">
    {keys.map(([key]) => <RideKey key={key} row={key === "W" ? 0 : 1} active={down.includes(key)}>{key}</RideKey>)}
  </div>;
}

function Hint({ binding, children }: { binding: ReactNode; children: ReactNode }) {
  return <span className={styles.hint}><span>{binding}</span>{children}</span>;
}

function Pop({ pad }: { pad: boolean }) {
  return pad ? <RideKey pad>RS</RideKey> : <>
    <MouseButton /> or <RideKey>K</RideKey><RideKey>I</RideKey>
  </>;
}

function BalanceHints({ rail, pad }: { rail: boolean; pad: boolean }) {
  return <>
    <Hint binding={pad ? <RideKey pad>LS</RideKey> : <><RideKey>W</RideKey><RideKey>S</RideKey></>}>
      {pad ? "Balance up / down" : "Balance"}
    </Hint>
    {rail ? <Hint binding={pad ? <RideKey pad>LS</RideKey> : <><RideKey>A</RideKey><RideKey>D</RideKey></>}>
      {pad ? "Tap sideways to exit" : "Tap to exit rail"}
    </Hint> : <Hint binding={pad ? <RideKey pad>LB</RideKey> : <><MouseButton right /> or <RideKey>G</RideKey></>}>
      {pad ? "Set down" : "Release to set down"}
    </Hint>}
    <Hint binding={<Pop pad={pad} />}>Pop out</Hint>
  </>;
}

function PadHints() {
  return <>
    <Hint binding={<RideKey pad>A / ×</RideKey>}>Hold to ride · tap to push</Hint>
    <div className={styles.pair}>
      <Hint binding={<RideKey pad>LS</RideKey>}>Turn</Hint>
      <Hint binding={<RideKey pad>RS</RideKey>}>Flick</Hint>
    </div>
    <div className={styles.pair}>
      <Hint binding={<RideKey pad>RB</RideKey>}>Crouch</Hint>
      <Hint binding={<RideKey pad>LB</RideKey>}>Brake</Hint>
    </div>
    <Hint binding={<RideKey pad>LS</RideKey>}>Down · manual<span className={styles.extra}> / up · nose</span></Hint>
  </>;
}

function DesktopHints() {
  return <>
    <Hint binding={<><RideKey>A</RideKey><RideKey>D</RideKey></>}>Turn<span className={styles.extra}> / spin</span></Hint>
    <Hint binding={<RideKey>Space</RideKey>}>Crouch<span className={styles.extra}> / pump</span></Hint>
    <Hint binding={<Pop pad={false} />}>Pop</Hint>
    <Hint binding={<><MouseButton right /> or <RideKey>G</RideKey></>}>Hold manual</Hint>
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
  return <div className={styles.controls} role="group" aria-label="Riding controls" data-keyboard={device === "keyboard" || undefined}>
    {!pad && <div className={styles.cluster}>
      {!balance && <Hint binding={<RideKey>W</RideKey>}>Ride · tap to push</Hint>}
      <Steering input={run.game.input} />
    </div>}
    <div className={styles.legend}>
      {balance ? <BalanceHints rail={balance === "grind"} pad={pad} />
        : pad ? <PadHints /> : <DesktopHints />}
    </div>
  </div>;
});
