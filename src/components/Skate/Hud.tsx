import { useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import type { SkateSession } from "@/lib/skate/session";
import { moves } from "@/lib/skate/gesture";
import { FlickPad } from "./FlickPad";
import styles from "./skate.module.css";

const format = new Intl.NumberFormat("en-US");
const touchKeys = [
  ["manual", "Manual"], ["grind", "Grind"], ["boost", "Turbo"], ["jump", "Ollie"],
] as const;
const flicks = [
  ["ollie", "Space", "↓ ↑", "M16 26V5m-6 6 6-6 6 6"],
  ["kickflip", "J", "↓ ↖", "M25 25 7 7h9M7 7v9"],
  ["heelflip", "U", "↓ ↗", "M7 25 25 7h-9m9 0v9"],
  ["shove", "K", "↓ ←", "M27 16H5l6-6m-6 6 6 6"],
  ["360", "O", "↓ ← ↑", "M20 27C1 27 1 5 20 5l-5 5m5-5-5-4"],
  ["varial", "I", "↓ ← ↗", "M4 6 16 26 28 6l-9 3m9-3-1 9"],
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
      <button key={action} onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        input.set(action, true);
      }} onLostPointerCapture={() => input.set(action, false)}>{name}</button>)}</div>
  </div>;
}

function Guide({ run }: { run: SkateSession }) {
  return <section className={styles.guide}>
    <div>
      <h2>Trick list</h2>
      <p>Hold Space on the way up a ramp. Release near the lip for a higher air. Or hold the left mouse button, draw a stroke and release.</p>
      <table>
        <thead><tr><th>Move</th><th>Mouse</th><th>Key</th><th>Stick</th></tr></thead>
        <tbody>{flicks.map(([move, key, pad, path]) =>
          <tr key={move}>
            <th>{moves[move]}</th>
            <td><svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg></td>
            <td>{key}</td><td>{pad}</td>
          </tr>)}</tbody>
      </table>
      <dl>
        <div><dt>Push / reverse</dt><dd>W / S · LS ↑ ↓</dd></div>
        <div><dt>Carve</dt><dd>A / D · LS ← →</dd></div>
        <div><dt>Turbo</dt><dd>Shift · RB</dd></div>
        <div><dt>Brake / slide</dt><dd>B · LB</dd></div>
        <div><dt>Grind / wallride</dt><dd>RMB / E / L · RT</dd></div>
        <div><dt>Manual</dt><dd>Q / M · LT</dd></div>
        <div><dt>Swap cameras</dt><dd>C · R3</dd></div>
        <div><dt>Retry</dt><dd>R · View</dd></div>
        <div><dt>Set / clear marker</dt><dd>F · L3</dd></div>
        <div><dt>Spin in air</dt><dd>A / D · LS ← →</dd></div>
      </dl>
      <p>Pop before the rail, then hold E or RT to land a grind. Jump off and hold Q or LT to link a manual. Follow the dashed left turn to ride up the CRT.</p>
      {run.score.best.line && <p className={styles.record}>Best combo · {format.format(run.score.best.score)}<br/>{run.score.best.line}</p>}
      <footer>
        <button onClick={run.togglePause}>Resume <kbd>{run.usingPad ? "A / ×" : "P"}</kbd></button>
        <button onClick={() => { run.game.clearCheckpoint(); run.game.reset(); run.togglePause(); }}>Start over</button>
        <button onClick={run.leave}>Exit <kbd>{run.usingPad ? "B / ○" : "Esc"}</kbd></button>
      </footer>
    </div>
  </section>;
}

function Combo({ run }: { run: SkateSession }) {
  const { status, tricks, points, base, multiplier, count } = run.score;
  const banked = status === "banked" || status === "record";
  const failed = status === "bail";
  return <div className={styles.feedback} data-status={status} data-top={run.topCombo || undefined}>
    {(points > 0 || failed) && <div key={status + count} className={styles.combo}>
      <div className={styles.result}>
        {failed ? <>Bail <b>{points ? "−" + format.format(points) : "×"}</b></> : banked
          ? <>{status === "record" ? "New best" : "Landed"} <b>+{format.format(points)}</b></>
          : <>{format.format(base)} <b>×{multiplier}</b></>}
      </div>
      {!!tricks.length && <div className={styles.line}>
        {count > 3 && "… + "}{tricks.slice(-3).join(" + ")}
      </div>}
    </div>}
    {run.meter > 0 && <div className={styles.meter}>
      <div style={{ transform: "scaleX(" + run.meter + ")" }} />
    </div>}
  </div>;
}

function Hints({ pad, marked }: { pad: boolean; marked: boolean }) {
  return <div className={styles.keys} data-pad={pad || undefined}>
    {pad ? <>
      <span><kbd>LS</kbd> Ride</span><span><kbd>RS</kbd> ↓ Flick ↑</span>
      <span><kbd>RT</kbd> Grind</span><span><kbd>LT</kbd> Manual</span>
      <span><kbd>RB</kbd> Turbo</span><span><kbd>LB</kbd> Brake</span>
      <span><kbd>L3</kbd> {marked ? "Clear" : "Marker"}</span><span><kbd>View</kbd> Retry</span>
    </> : <>
      <span><kbd>W S</kbd> Ride</span><span><kbd>A D</kbd> Turn</span>
      <span><kbd>Shift</kbd> Turbo</span><span><kbd>Space</kbd> Hold & release</span>
      <span><kbd>E</kbd> Grind</span><span><kbd>Q</kbd> Manual</span>
      <span><kbd>B</kbd> Brake</span><span><kbd>F</kbd> {marked ? "Clear" : "Marker"}</span>
      <span><kbd>R</kbd> Retry</span>
      <span className={styles.drawHint}>Mouse <kbd>↖ ↑ ↗</kbd> Flick</span>
    </>}
  </div>;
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
  const { score, usingPad: pad, paused, leaving, started, chasing } = run;
  const { boost, braking, sliding, wallRide } = run.game.board;
  const riding = started && !paused && !leaving;
  return <dialog ref={dialog} className={styles.hud} aria-label="Fingerboard" data-lenis-prevent=""
    onCancel={e => { e.preventDefault(); run.leave(); }} data-leaving={leaving || undefined}>
    {riding && <FlickPad run={run} />}
    {!paused && <header>
      <div className={styles.score}>
        <span>Session</span>
        <strong aria-live="polite">{format.format(score.total)}</strong>
        <span>Best combo <b>{format.format(score.best.score)}</b></span>
        {run.message && <em role="status">{run.message}</em>}
        {(wallRide || braking || boost > .25) && <em>{wallRide ? "Wallride" : sliding ? "Slide" : braking ? "Brake" : "Turbo"}</em>}
      </div>
      <nav>
        <button onClick={run.switchCamera} disabled={!started}>{chasing ? "Desk view" : "Chase cam"} <kbd>{pad ? "R3" : "C"}</kbd></button>
        <button onClick={run.togglePause}>Tricks <kbd>{pad ? "Menu" : "P"}</kbd></button>
        {run.audio && <button aria-label={run.muted ? "Enable sound" : "Mute sound"} onClick={run.toggleMute}>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 7h3l5-4v14l-5-4H2Z" />
            <path d={run.muted ? "m13 8 5 5m0-5-5 5" : "M13 7q3 3 0 6M16 4q5 6 0 12"} />
          </svg>
        </button>}
        <button onClick={run.leave}>Exit {!pad && <kbd>Esc</kbd>}</button>
      </nav>
    </header>}
    {riding && <>
      {!chasing && <svg ref={node => run.attachPointer(node)} className={styles.pointer} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 2 17 10 5 18l3-8Z" />
      </svg>}
      <Combo run={run} />
      <Hints pad={pad} marked={!!run.game.checkpoint} />
      {!pad && <Touch run={run} />}
    </>}
    {paused && <Guide run={run} />}
  </dialog>;
}
