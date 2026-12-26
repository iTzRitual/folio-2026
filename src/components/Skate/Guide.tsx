import { FLIPS } from "@/config/skateTricks";
import { lines, noseName } from "@/lib/skate/book";
import { moves } from "@/lib/skate/gesture";
import type { SkateSession } from "@/lib/skate/session";
import styles from "./skate.module.css";

const flicks = [
  ["ollie", "N", "↑", "↓ ↑"],
  ["kickflip", "J", "↖", "↓ ↖"],
  ["heelflip", "U", "↗", "↓ ↗"],
  ["shove", "K", "←", "↓ ←"],
  ["frontShove", "H", "→", "↓ →"],
  ["360", "O", "↶", "↓ ← ↑"],
  ["front360", "Y", "↷", "↓ → ↑"],
  ["varial", "I", "↙ ↖", "↓ ← ↗"],
] as const;

const combos = [
  ["doubleKick", "J J", "X X"],
  ["doubleHeel", "U U", "RS → + X X"],
  ["hard", "H J", "FS Shove + X"],
  ["varialHeel", "H U", "RS → + B X"],
  ["inward", "K U", "B then RS → + X"],
  ["tre", "O J", "B B X"],
  ["laser", "Y U", "RS → + B B X"],
  ["hard360", "Y J", "FS 360 + X"],
  ["inward360", "O U", "360 then RS → + X"],
  ["nightmare", "I J", "B X X"],
  ["daydream", "H U U", "RS → + B X X"],
  ["tripleKick", "J J J", "X X X"],
  ["tripleHeel", "U U U", "RS → + X X X"],
] as const;

const pages = ["Flips", "Combos", "Timing", "Controls"];

function Mark({ run, name }: { run: SkateSession; name: string }) {
  const done = run.book.landed.has(name);
  return <td data-landed={done || undefined} aria-label={name + (done ? " landed" : " to learn")}>{done ? "✓" : "·"}</td>;
}

function Flips({ run, advanced }: { run: SkateSession; advanced: boolean }) {
  return <>
    <p>{advanced
      ? "Tap in quick succession or draw separate flicks. Charge N or V before triples, or find a big drop."
      : "Release N to pop the tail or V for a nollie. Hold either to charge, then tap a trick. For a nose flick, mirror ↑ to ↓ on the mouse or reverse the vertical stick motion."}</p>
    <table>
      <thead><tr><th>Move</th><th>Keys</th>{!advanced && <th>Flick</th>}<th>{advanced ? "Pad" : "RS"}</th><th>Tail</th><th>Nose</th></tr></thead>
      <tbody>{advanced ? combos.map(([move, key, pad]) => {
        const { name } = FLIPS[move];
        return <tr key={move}>
          <th>{name}</th><td>{key}</td><td>{pad}</td>
          <Mark run={run} name={name} /><Mark run={run} name={noseName(name)} />
        </tr>;
      }) : flicks.map(([move, key, mouse, pad]) =>
        <tr key={move}>
          <th>{moves[move]}</th><td>{key}</td><td className={styles.stroke}>{mouse}</td><td>{pad}</td>
          <Mark run={run} name={moves[move]} /><Mark run={run} name={noseName(moves[move])} />
        </tr>)}</tbody>
    </table>
    <p>{advanced
      ? "On a pad, hold the right stick up before the first button for nollie. Keep it tilted right for heel and frontside taps."
      : "Hold the left mouse button, draw and release. Hold V to pop a scoop from the nose. Tap X for a kickflip or B for a shove-it on a pad."}</p>
  </>;
}

function Timing({ run }: { run: SkateSession }) {
  return <>
    <p>For a late flip, let go of N or V first. Flick near the top of the jump or after catching a flip. Allow time to get the wheels back under you.</p>
    <table>
      <thead><tr><th>Move</th><th>Keys</th><th>Pad</th><th>Done</th></tr></thead>
      <tbody>{lines.map(([name, keys, pad]) =>
        <tr key={name}>
          <th>{name}</th><td colSpan={pad ? 1 : 2}>{keys}</td>{pad && <td>{pad}</td>}
          <Mark run={run} name={name} />
        </tr>)}</tbody>
    </table>
    <p>Try J, wait for the catch, then tap K. Land in a manual to link the next trick.</p>
  </>;
}

function Controls() {
  return <>
    <dl>
      <div><dt>Push / reverse</dt><dd>W / S · LS ↑ ↓</dd></div>
      <div><dt>Carve</dt><dd>A / D · LS ← →</dd></div>
      <div><dt>Swap ends</dt><dd>Space · Y / △</dd></div>
      <div><dt>Grind assist</dt><dd>RMB / L · RT</dd></div>
      <div><dt>Turbo</dt><dd>Shift · RB</dd></div>
      <div><dt>Brake / slide</dt><dd>W + S · LB</dd></div>
      <div><dt>Wallride</dt><dd>RMB / L · RT</dd></div>
      <div><dt>Manual</dt><dd>M · LT</dd></div>
      <div><dt>Zoom CRT</dt><dd>C · R3</dd></div>
      <div><dt>Retry</dt><dd>R · View</dd></div>
      <div><dt>Set / clear marker</dt><dd>F · L3</dd></div>
      <div><dt>Spin in air</dt><dd>A / D · LS ← →</dd></div>
    </dl>
    <p>Set a marker before an obstacle and retry the same line. Land in line with a rail or ride along a ramp edge to grind. Steer away or pop out.</p>
  </>;
}

export function Guide({ run }: { run: SkateSession }) {
  const page = run.guide;
  return <section className={styles.guide}>
    <div>
      <header>
        <h2>Trick list</h2>
        <span>{run.book.landed.size} / {run.book.size} landed</span>
      </header>
      <div className={styles.tabs} role="group" aria-label="Trick list pages">
        {pages.map((title, index) => <button key={title} aria-pressed={page === index}
          onClick={() => run.showGuide(index)}>{title}</button>)}
      </div>
      {page < 2 ? <Flips run={run} advanced={page === 1} /> : page === 2 ? <Timing run={run}/> : <Controls/>}
      <footer>
        <button onClick={run.togglePause}>Resume <kbd>{run.usingPad ? "A / ×" : "P"}</kbd></button>
        <button onClick={() => { run.game.clearCheckpoint(); run.game.reset(); run.togglePause(); }}>Start over</button>
        <button onClick={run.leave}>Exit <kbd>{run.usingPad ? "B / ○" : "Esc"}</kbd></button>
      </footer>
      <small>{run.usingPad ? "LB / RB" : "← / →"} to change page</small>
    </div>
  </section>;
}
