import { useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import type { SkateSession } from "@/lib/skate/session";
import type { SkateAction } from "@/lib/skate/input";
import styles from "./skate.module.css";

const format = new Intl.NumberFormat("en-US");
const touchKeys = [
  ["flip", "Flip"], ["shove", "Shove"], ["manual", "Manual"], ["grind", "Grind"], ["jump", "Ollie"],
] as const;
const bindings = [
  ["Steer", "WASD / ↑←↓→", "Left stick"],
  ["Ollie", "Hold & release Space", "↓ flick ↑"],
  ["Kickflip", "J", "↓ flick ↖"],
  ["Heelflip", "U", "↓ flick ↗"],
  ["Pop Shove-it", "K", "↓ scoop ←"],
  ["360 Shove-it", "O", "↓ ← ↑"],
  ["Varial Kickflip", "I", "↓ ← ↗"],
  ["Grind", "Hold L", "Hold RT / R2"],
  ["Manual", "Hold M", "Hold LT / L2"],
  ["Reset board", "R", "View / Share"],
] as const;

function Touch({ run }: { run: SkateSession }) {
  const { input } = run.game;
  const pointer = useRef<number>(undefined);
  function steer(e: PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = 2 * (e.clientX - rect.left) / rect.width - 1;
    const z = 2 * (e.clientY - rect.top) / rect.height - 1;
    input.stick(x, z);
    const reach = 33 / Math.max(1, Math.hypot(x, z));
    e.currentTarget.style.setProperty("--x", x * reach + "%");
    e.currentTarget.style.setProperty("--z", z * reach + "%");
  }
  function press(e: PointerEvent<HTMLButtonElement>, action: SkateAction) {
    e.currentTarget.setPointerCapture(e.pointerId);
    input.set(action, true);
  }
  return <div className={styles.touch}>
    <button className={styles.stick} aria-label="Steer" onPointerDown={e => {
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
      <button key={action} onPointerDown={e => press(e, action)}
        onLostPointerCapture={() => input.set(action, false)}>{name}</button>)}</div>
  </div>;
}

function Guide({ run }: { run: SkateSession }) {
  return <section className={styles.guide}>
    <div>
      <h2>Trick list</h2>
      <p>{run.usingPad ? "Steer right and hold RT / R2" : "Hold D + L"} to grind the rail. {run.usingPad ? "Flick ↓ then ↑" : "Tap J"} to jump off. Chain tricks before the bar runs out.</p>
      <table>
        <thead><tr><th>Move</th><th>Keyboard</th><th>Gamepad</th></tr></thead>
        <tbody>{bindings.map(([name, keyboard, pad]) =>
          <tr key={name}><th>{name}</th><td>{keyboard}</td><td>{pad}</td></tr>)}</tbody>
      </table>
      <p>Use the right stick for flicks. Pull down to load the tail, then flick in one motion.</p>
      {run.score.best.line && <p>Best combo · {format.format(run.score.best.score)}<br/>{run.score.best.line}</p>}
      <footer>
        <button onClick={run.togglePause}>Resume {run.usingPad ? "· A / ×" : "· P"}</button>
        <button onClick={run.leave}>Back to desk {run.usingPad ? "· B / ○" : "· Esc"}</button>
      </footer>
    </div>
  </section>;
}

export function SkateHud({ run }: { run: SkateSession }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useSyncExternalStore(run.subscribe, run.snapshot, run.snapshot);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    node.focus({ preventScroll: true });
    return () => node.close();
  }, []);
  const { score, usingPad: connected, paused, leaving, started } = run;
  const { status, tricks, total, best, points, base, multiplier } = score;
  const banked = status === "banked" || status === "record";
  const failed = status === "bail";
  const visible = points > 0 || failed;
  return <dialog ref={dialog} className={styles.hud} aria-label="Fingerboard" data-lenis-prevent=""
    onCancel={e => { e.preventDefault(); run.leave(); }} data-leaving={leaving || undefined}>
    <header>
      <div className={styles.score}>
        <span>Session</span>
        <strong aria-live="polite">{format.format(total)}</strong>
        <small>Best combo <b>{format.format(best.score)}</b></small>
      </div>
      <nav>
        <button onClick={run.togglePause}>Tricks <kbd>{connected ? "Menu" : "P"}</kbd></button>
        {run.audio && <button aria-label={run.muted ? "Enable sound" : "Mute sound"} onClick={run.toggleMute}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 7h3l5-4v14l-5-4H2Z" />
            <path d={run.muted ? "m13 8 5 5m0-5-5 5" : "M13 7q3 3 0 6M16 4q5 6 0 12"} />
          </svg>
        </button>}
        <button onClick={run.leave}>Exit {!connected && <kbd>Esc</kbd>}</button>
      </nav>
    </header>
    {started && !paused && <>
      <div className={styles.feedback} data-status={status}>
        {visible && <div key={status + score.count} className={styles.combo}>
          <div className={styles.result}>
            {failed ? <>Bail <b>{points ? "−" + format.format(points) : "×"}</b></> : banked
              ? <>{status === "record" ? "New best" : "Landed"} <b>+{format.format(points)}</b></>
              : <>{format.format(base)} <b>×{multiplier}</b></>}
          </div>
          {!!tricks.length && <div className={styles.line}>
            {score.count > 3 && "… + "}{tricks.slice(-3).join(" + ")}
          </div>}
        </div>}
        {run.meter > 0 && <div className={styles.meter}><div style={{ transform: "scaleX(" + run.meter + ")" }} /></div>}
      </div>
      <div className={styles.keys} data-pad={connected || undefined}>
        {connected
          ? <><span><kbd>LS</kbd> Steer</span><span><kbd>RS</kbd> ↓ Flick ↑</span><span><kbd>RT</kbd> Grind</span><span><kbd>LT</kbd> Manual</span></>
          : <><span><kbd>WASD</kbd> Steer</span><span><kbd>Space</kbd> Ollie</span>
            <span><kbd>J</kbd> Flip</span><span><kbd>K</kbd> Shove</span><span><kbd>L</kbd> Grind</span>
            <span><kbd>M</kbd> Manual</span><span><kbd>R</kbd> Reset</span></>}
      </div>
      {!connected && <Touch run={run} />}
    </>}
    {paused && <Guide run={run} />}
  </dialog>;
}
