import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MANUAL_TRICKS, RAIL_TRICKS } from "@/config/skateGrind";
import { FLIPS } from "@/config/skateTricks";
import { useInputMode } from "@/hooks/useInputMode";
import { lines, noseName } from "@/lib/skate/book";
import { combos, describeSteps, type GuideStep, type Combo } from "@/lib/skate/guide";
import { flickKeys } from "@/lib/skate/keyboard";
import type { SkateSession } from "@/lib/skate/session";
import { ComboPreview, type Selection } from "./ComboPreview";
import styles from "./skate.module.css";

const flicks = ["ollie", "kickflip", "heelflip", "shove", "frontShove", "360", "front360"] as const;
type Flick = typeof flicks[number];
const pages = ["Flips", "Combos", "Timing", "Controls"];

type DeviceMode = { pad: boolean; touch: boolean; keyboard: boolean };
type Page = { run: SkateSession } & DeviceMode;
type Diagram = { move: Flick; pad: boolean; nose?: boolean };
const shapes = {
  pop: [20, 33, "M20 33V6", 20, 6, -90],
  diagonal: [31, 31, "M31 31 8 8", 8, 8, -135],
  stickDiagonal: [20, 34, "M20 34Q18 19 10 10", 10, 10, -129],
  sweep: [32, 20, "M32 20H6", 6, 20, 180],
  hook: [29, 8, "M29 8V24Q29 30 23 30H6", 6, 30, 180],
  stickSweep: [20, 34, "M20 34A14 14 0 0 1 6 20", 6, 20, -90],
  arc: [23, 34, "M23 34C2 34 2 6 23 6", 23, 6, 0],
  stickArc: [20, 34, "M20 34A14 14 0 0 1 20 6", 20, 6, 0],
} as const;

function Flick({ move, pad, nose = false }: Diagram) {
  const right = move === "heelflip" || move === "frontShove" || move === "front360";
  const vertical = nose ? "down" : "up", horizontal = right ? "right" : "left";
  const shove = move === "shove" || move === "frontShove";
  const spin = move === "360" || move === "front360";
  const [x, y, d, endX, endY, angle] = move === "ollie" ? shapes.pop
    : spin ? pad ? shapes.stickArc : shapes.arc
    : shove ? pad ? shapes.stickSweep : nose ? shapes.hook : shapes.sweep
    : pad ? shapes.stickDiagonal : shapes.diagonal;
  const start = pad ? (nose ? "From the top, " : "From the bottom, ") : "";
  const direction = move === "ollie" ? vertical : spin ? "sweep " + horizontal + " and " + vertical
    : shove ? !pad && nose ? "up then " + horizontal : horizontal : vertical + " and " + horizontal;
  return <svg className={styles.flick} viewBox="0 0 40 40" width="36" height="36" role="img" aria-label={start + direction}>
    {pad && <circle cx="20" cy="20" r="14" className={styles.rim} />}
    <g transform={`translate(${right ? 40 : 0} ${nose ? 40 : 0}) scale(${right ? -1 : 1} ${nose ? -1 : 1})`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M-8 -5 1 0-8 5-6 0Z" fill="currentColor" stroke="currentColor" strokeLinejoin="round"
        transform={`translate(${endX} ${endY}) rotate(${angle})`} />
      <circle cx={x} cy={y} r="3.8" fill="white" stroke="#111317" strokeWidth="1.5" />
    </g>
  </svg>;
}

const angles = { load: 90, left: 180, right: 0, kick: -135, heel: -45 };
function Sequence({ steps, nose }: { steps: readonly GuideStep[]; nose: boolean }) {
  const width = 30 * steps.length - 4;
  return <svg className={styles.sequence} viewBox={`0 0 ${width} 26`} width={width} height="26" aria-hidden="true">
    <path d={`M13 13H${width - 13}`} stroke="#777e86" strokeWidth="1.5" />
    {steps.map((step, i) => {
      const last = i === steps.length - 1;
      const transform = step === "return" ? `scale(${steps[i - 1] === "left" ? 1 : -1} ${nose ? -1 : 1})`
        : `rotate(${angles[step] * (nose ? -1 : 1)})`;
      return <g key={i} transform={`translate(${13 + i * 30} 13) ${transform}`}>
        <circle r="12" fill={last ? "currentColor" : "#1f2329"} stroke={last ? "currentColor" : "#515661"} />
        {step === "return" ? <>
          <path d="M-7 -3Q-7 5 0 5H6M3 2 6 5 3 8" fill="none" stroke="white" strokeWidth="2.1"
            strokeLinecap="round" strokeLinejoin="round" />
          <circle cy="-3" r="2.5" fill="#fffdf1" />
        </> : <path d="M-6 0H6M1 -5 6 0 1 5" fill="none" stroke={last ? "#111317" : "white"} strokeWidth="2.4"
          strokeLinecap="round" strokeLinejoin="round" />}
        {!i && <circle cx="-6" r="2.3" fill="white" />}
      </g>;
    })}
  </svg>;
}

function Mark({ run, name }: { run: SkateSession; name: string }) {
  const done = run.book.landed.has(name);
  return <svg className={styles.mark} data-landed={done || undefined} width="14" height="14" viewBox="0 0 16 16"
    role="img" aria-label={name + (done ? " landed" : " to learn")}>
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" stroke="currentColor" fill={done ? "currentColor" : "none"} />
    {done && <path d="m4.5 8 2.4 2.5 4.8-5" fill="none" stroke="#111317" strokeWidth="2" strokeLinejoin="round" />}
  </svg>;
}

function keys(move: Flick | Combo[0], nose: boolean) {
  return [nose ? "I" : "K", ...flickKeys(move)].join(" ");
}

function Combinations({ run, selection, select, keyboard }: {
  keyboard: boolean;
  run: SkateSession;
  selection: Selection;
  select: (combo: Combo, nose: boolean) => void;
}) {
  return <>
    <table className={styles.comboList}>
      <thead><tr><th>Pick a move</th><th>Tail</th><th>Nose</th></tr></thead>
      <tbody>{combos.map(combo => {
        const [move, ...steps] = combo, { name } = FLIPS[move];
        const route = ["load", ...steps] as const;
        return <tr key={move}>
          <th scope="row">{name}</th>
          {[false, true].map(nose => {
            const label = nose ? noseName(name) : name;
            const progress = run.book.landed.has(label) ? "Landed" : "To learn";
            return <td key={String(nose)}>
              <button className={styles.diagram} aria-controls="skate-combo-preview"
                aria-pressed={selection.combo === combo && selection.nose === nose}
                aria-label={label + ". " + (keyboard ? keys(move, nose) : describeSteps(route, nose)) + " " + progress}
                onFocus={e => { if (e.currentTarget.matches(":focus-visible")) select(combo, nose); }}
                onClick={() => select(combo, nose)}>
                <span>{nose ? "Nose" : "Tail"}</span>
                {keyboard ? <kbd>{keys(move, nose)}</kbd> : <Sequence steps={route} nose={nose} />}
                <Mark run={run} name={label} />
              </button>
            </td>;
          })}
        </tr>;
      })}</tbody>
    </table>
    {!keyboard && <p>Hold the first direction to charge for triples. Keep the whole gesture in one motion.</p>}
  </>;
}

function Flips({ run, pad, touch, keyboard }: Page) {
  const basics = keyboard ? "Hold K for the tail or I for the nose. Tap the other keys in order, then release the first key to pop. Hold longer to jump higher."
    : pad ? "Start the right stick at the white dot. Hold to charge, then sweep to the arrow and release."
    : touch ? "Touch an open spot and swipe from the white dot to the arrow. Hold before the swipe to jump higher."
      : "Hold the left mouse button, draw from the white dot to the arrow and release. Hold longer to jump higher.";
  return <>
    <p>{basics}</p>
    <table className={styles.flickList}>
      <thead><tr><th>Move</th><th>Tail</th><th>Nose</th></tr></thead>
      <tbody>{flicks.map(move => {
        const name = move === "ollie" ? "Ollie" : FLIPS[move].name;
        return <tr key={move}>
          <th scope="row">{name}</th>
          {[false, true].map(nose => <td key={String(nose)}>
            <div className={styles.diagram}>
              {keyboard ? <kbd>{keys(move, nose)}</kbd> : <Flick move={move} nose={nose} pad={pad} />}
              <Mark run={run} name={nose ? noseName(name) : name} />
            </div>
          </td>)}
        </tr>;
      })}</tbody>
    </table>
    <p>Popping off the nose gives you a nollie. Both versions count separately when you land the combo.</p>
  </>;
}

type TimingMove = typeof lines[number][1];
const contacts = { ...RAIL_TRICKS, ...MANUAL_TRICKS };

function isContact(move: TimingMove): move is keyof typeof contacts {
  return move in contacts;
}

function ContactIcon({ move }: { move: keyof typeof contacts }) {
  const manual = move === "manual" || move === "noseManual";
  const slide = move === "boardslide" || move === "noseslide" || move === "tailslide";
  const nose = move === "nosegrind" || move === "noseslide" || move === "noseManual";
  const centered = move === "grind" || move === "boardslide";
  const angle = centered ? 0 : nose ? 16 : -16;
  const x = centered ? 22 : nose ? 39 : 5;
  const y = centered ? 13 : manual ? 11 : 10;
  return <svg width="42" height="28" viewBox="0 0 44 28" aria-hidden="true" fill="none"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
    {slide ? <path transform={`translate(${x} 15)`} d="M-3 0H3V4H-3ZM0 4V9" stroke="#929da9" />
      : <path d="M3 22H41" stroke={manual ? "#606776" : "#929da9"} strokeWidth={manual ? 1 : 3} />}
    <g transform={`translate(22 ${y}) rotate(${angle})`}>
      <path d="M-19 -3Q-16 0 -12 0H12Q16 0 19 -3" stroke="#fffdf1" />
      {[-1, 1].map(side => <circle key={side} cx={side * 12} cy="4" r="2.5"
        stroke={!slide && (centered || nose === (side > 0)) ? "var(--acid)" : "#929da9"} />)}
      {slide && <path d={centered ? "M-4 0H4" : nose ? "M12 0Q16 0 19 -3" : "M-19 -3Q-16 0 -12 0"}
        stroke="var(--acid)" strokeWidth="3" />}
    </g>
  </svg>;
}

function TimingInput({ move, pad, touch, keyboard }: { move: TimingMove } & DeviceMode) {
  const turn = pad ? "LS left or right" : touch ? "the stick sideways" : "A or D";
  const pop = keyboard ? <kbd>K</kbd> : <Flick move="ollie" pad={pad} />;
  switch (move) {
    case "spin": return <>{pop}Hold {turn} in air</>;
    case "fullSpin": return <>Hold {turn} off a quarter</>;
    case "manual": return keyboard ? "W then S" : pad ? "LS ↑ then ↓ or hold LT" : touch ? "Stick ↑ then ↓ or hold Manual" : "W then S or hold RMB and drag down";
    case "noseManual": return keyboard ? "S then W" : pad ? "LS ↓ then ↑" : touch ? "Stick ↓ then ↑" : "S then W or hold RMB and drag up";
    case "slide": return <>Tap {turn} to land sideways</>;
    case "grind": return "Land parallel with both trucks on the rail";
    case "nosegrind": return "Angle the front truck onto the rail";
    case "fiveO": return "Angle the rear truck onto the rail";
    case "boardslide": return "Turn or shove across the rail, centered";
    case "noseslide": return "Turn across and catch the rail under the nose";
    case "tailslide": return "Turn across and catch the rail under the tail";
    case "stairs": return "Clear the three steps beside the hubba";
    case "dropIn": return <>Ride straight up a quarter. Hold {keyboard ? "G" : pad ? "RT" : touch ? "Grind" : "RMB"} at the lip, then release.</>;
    case "quarter": return <>{pop}Pop at the lip</>;
    default: return <>
      {pop}
      <svg className={styles.wait} width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
        role="img" aria-label="Wait for the peak" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="10" cy="10" r="8" /><path d="M10 5v5l3 2" />
      </svg>
      {keyboard ? <kbd>{flickKeys(move)}</kbd> : <Flick move={move} pad={pad} />}
    </>;
  }
}

function Timing({ run, pad, touch, keyboard }: Page) {
  return <>
    <p>While rolling or just before landing, tap ↑ then ↓ for a manual. Reverse the order for a nose manual. Release both directions.
      On rails, the contact point picks the trick. To aim in the air, {keyboard ? "hold I for nose or K for tail" :
        <>{pad ? "hold RS" : touch ? "swipe and hold" : "drag and hold LMB"} up for nose or down for tail</>}.</p>
    <table className={styles.timing}>
      <thead><tr><th>Move</th><th>How to land it</th><th aria-label="Landed" /></tr></thead>
      <tbody>{lines.map(([name, move]) =>
        <tr key={name}>
          <th scope="row">{name}{isContact(move) && <span className={styles.points}>
            {contacts[move].points} pts
          </span>}</th>
          <td><div>
            {isContact(move) && <ContactIcon move={move} />}
            <TimingInput move={move} pad={pad} touch={touch} keyboard={keyboard} />
          </div></td>
          <td><Mark run={run} name={name} /></td>
        </tr>)}</tbody>
    </table>
    <p>Keep the deck between the red ends with {keyboard ? "W / S" : pad ? "LS up and down" : touch ? "the stick" : "W / S or a vertical RMB drag"}.
      Tap left or right again to leave a rail. {keyboard ? "Tap K or I" : "Flick"} to pop out of either trick. Finish late flips near the peak.</p>
  </>;
}

function Controls({ pad, touch, keyboard }: DeviceMode) {
  if (touch) return <>
    <p>Tap the stick forward to push. Hold Crouch for a higher pop. Release it in the bottom curve of a ramp to pump for speed.</p>
    <dl>{[
      ["Ride / reverse", "Stick up / down"], ["Turn / spin", "Stick left / right"],
      ["Pop / flip", "Swipe"], ["Grind assist", "Hold Grind"],
      ["Drop in", "Release Grind at lip"],
      ["Manual", "Stick ↑ ↓ or hold Manual"], ["Nose manual", "Stick ↓ ↑"],
      ["Balance", "Stick up / down"], ["Leave rail", "Tap stick left / right"],
      ["Set manual down", "Tap or release Manual"], ["Crouch / pump", "Hold / release Crouch"],
    ].map(([action, key]) => <div key={action}><dt>{action}</dt><dd>{key}</dd></div>)}</dl>
    <p>Use Swap ends to change the leading truck. Tap Zoom CRT to follow the board closely.</p>
  </>;
  const rows = [
    ["Ride / reverse", "W / S", "LS up / down"],
    ["Push for speed", "Tap W in rhythm", "Flick LS forward"],
    ["Turn / spin", "A / D", "LS left / right"],
    ["Swap ends", "Shift", "Y / △"],
    ["Crouch / pump", "Hold / release Space", "Hold / release RB"],
    ["Brake / slide", "W + S", "LB"],
    [keyboard ? "Pop / flip / shove" : "Pop / flip", keyboard ? "K / I · J / L · U / O" : "Drag LMB", "Right stick"],
    ["Grind assist", keyboard ? "Hold G" : "Hold RMB", "Hold RT"],
    ["Drop in", keyboard ? "Hold G at lip, release" : "Hold RMB at lip, release", "Hold RT at lip, release"],
    ["Manual", keyboard ? "W → S" : "W → S or RMB ↓", "LS ↑ ↓ or hold LT"],
    ["Nose manual", keyboard ? "S → W" : "S → W or RMB ↑", "LS ↓ ↑"],
    ["Balance", keyboard ? "W / S" : "W / S or drag RMB", "LS up / down"],
    ["Leave rail", "Tap A / D", "Tap LS left / right"],
    ["Set manual down", keyboard ? "W + S" : "W + S or release RMB", "LB or release LT"],
    ["Zoom CRT", "C", "R3"],
    ["Set / clear marker", "F", "L3"],
    ["Retry", "R", "View"],
    ["Trick list", "P", "Menu"],
    ["Exit", "Esc", "Menu then B / ○"],
  ];
  return <>
    <p>{keyboard ? "Hold W to cruise. Tap W to build speed. Use K or I to pop, J or L to flip and U or O to shove."
      : pad ? "Hold the left stick forward to cruise. Tap it forward to build speed. Use the right stick for tricks."
      : "Hold W to cruise. Tap W to build speed. Draw tricks with the left mouse button."}
      {" "}Crouch for a lower camera and a higher pop. Release in the bottom curve of a ramp to pump for speed.</p>
    <dl>{rows.map(([action, key, button]) => <div key={action}>
      <dt>{action}</dt><dd>{pad ? button : key}</dd>
    </div>)}</dl>
    <p>{keyboard && "Tab between the board and controls. "}Retry returns you to the last safe spot. Set a marker to return to the red X instead.</p>
  </>;
}

function Device({ pad, touch = false }: { pad: boolean; touch?: boolean }) {
  return <svg viewBox="0 0 22 22" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    {pad ? <>
      <circle cx="11" cy="11" r="9" />
      <circle cx="11" cy="11" r="5.3" />
      <path d="M9 10V8h2.5a1.8 1.8 0 0 1 0 3.6H9v2.5m2-2.5 2 2.5" />
    </> : touch ? <path d="M7 12V5a1.8 1.8 0 0 1 3.6 0v5l5 1a4 4 0 0 1 3 4v1a4 4 0 0 1-4 4h-4a6 6 0 0 1-4-2l-4-5a1.7 1.7 0 0 1 2.4-2.4L7 12Z" /> : <>
      <rect x="4" y="1.5" width="14" height="19" rx="6.5" />
      <path d="M11 1.5V10H4m7 0h7" />
      <path d="M10 3V9H5Q5 3 10 3" fill="currentColor" stroke="none" />
    </>}
  </svg>;
}

function bindGuide(pad: SkateSession["pad"], body: HTMLDivElement, choose?: SkateSession["pad"]["choose"]) {
  let last = 0;
  pad.choose = choose;
  pad.scroll = (direction, now) => {
    body.scrollBy(0, direction * Math.min(40, now - last) * .46);
    last = now;
  };
  return () => {
    pad.scroll = undefined;
    pad.choose = undefined;
  };
}

export function Guide({ run }: { run: SkateSession }) {
  const page = run.guide;
  const [choice, setChoice] = useState<"pad" | "pointer" | "keyboard">();
  const [selection, setSelection] = useState<Selection>(() => ({
    combo: combos.find(([move]) => move === "tre") ?? combos[0], nose: false, take: 0,
  }));
  function select(combo: Combo, nose: boolean) {
    setSelection(previous => ({ combo, nose, take: previous.take + 1 }));
  }
  const body = useRef<HTMLDivElement>(null);
  const device = choice ?? (run.usingPad ? "pad" : run.usingKeyboard ? "keyboard" : "pointer");
  const pad = device === "pad";
  const keyboard = device === "keyboard";
  const coarse = useInputMode() === "coarse";
  const mode = { pad, keyboard, touch: coarse && device === "pointer" };
  const activeTab = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    activeTab.current?.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => bindGuide(run.pad, body.current!, page !== 1 ? undefined : (x, y) => {
    setChoice("pad");
    setSelection(previous => ({
      combo: combos[(combos.indexOf(previous.combo) + y + combos.length) % combos.length],
      nose: x ? x > 0 : previous.nose,
      take: previous.take + 1,
    }));
  }), [run, page]);
  useLayoutEffect(() => {
    if (page === 1 && run.usingPad)
      body.current?.querySelector("button[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }, [run, page, selection]);
  return <section className={styles.guide} aria-label="Trick list">
    <div>
      <header>
        <h2>Trick list</h2>
        <span>{run.book.landed.size} / {run.book.size} landed</span>
      </header>
      <div className={styles.tabs} role="group" aria-label="Trick list pages">
        {pages.map((title, index) => <button key={title} ref={page === index ? activeTab : null} aria-pressed={page === index}
          onClick={() => run.showGuide(index)}>{title}</button>)}
      </div>
      <div className={styles.devices} role="group" aria-label="Show controls for">
        <button aria-pressed={device === "pointer"} onClick={() => setChoice("pointer")}><Device pad={false} touch={coarse} />{coarse ? "Touch" : "Mouse"}</button>
        <button aria-pressed={keyboard} onClick={() => setChoice("keyboard")}>Keyboard</button>
        <button aria-pressed={pad} onClick={() => setChoice("pad")}><Device pad />Right stick</button>
      </div>
      {page === 1 && <ComboPreview selection={selection} pad={pad} keyboard={keyboard} replay={() => select(selection.combo, selection.nose)} />}
      <div key={page} ref={body} className={styles.guideBody} role="region" aria-label={pages[page]} tabIndex={0}>
        {page === 0 ? <Flips run={run} {...mode} />
          : page === 1 ? <Combinations keyboard={keyboard} run={run} selection={selection} select={select} />
          : page === 2 ? <Timing run={run} {...mode} /> : <Controls {...mode} />}
      </div>
      <footer>
        <button onClick={run.togglePause}>Resume <kbd>{run.usingPad ? "A / ×" : "P"}</kbd></button>
        <button onClick={() => { run.game.clearCheckpoint(); run.game.reset(); run.togglePause(); }}>Start over</button>
        <button onClick={run.leave}>Exit <kbd>{run.usingPad ? "B / ○" : "Esc"}</kbd></button>
      </footer>
      <small>{run.usingPad
        ? (page === 1 ? "D-pad to pick · " : "") + "LB / RB to change page · LS to scroll"
        : "← / → to change page"}</small>
    </div>
  </section>;
}
