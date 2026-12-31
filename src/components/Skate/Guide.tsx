import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MANUAL_TRICKS, RAIL_TRICKS } from "@/config/skateGrind";
import { FLIPS } from "@/config/skateTricks";
import { useInputMode } from "@/hooks/useInputMode";
import { lines, noseName } from "@/lib/skate/book";
import { moveLabel } from "@/lib/skate/gesture";
import { combos, describeSteps, type GuideStep, type Combo } from "@/lib/skate/guide";
import { flickKeys } from "@/lib/skate/keyboard";
import type { SkateSession } from "@/lib/skate/session";
import { ComboPreview, type Selection } from "./ComboPreview";
import { ends, flicks, pinLimit, ridingHints, usePins, type Hint } from "./guidePins";
import styles from "./guide.module.css";

type Flick = typeof flicks[number];
const pages = ["Flips", "Combos", "Timing", "Controls"];
const devices = { mouse: "Mouse", keyboard: "Keyboard", pad: "Right stick", touch: "Touch" };
type Device = keyof typeof devices;
type Pins = ReturnType<typeof usePins> & { current?: string };

type DeviceMode = { pad: boolean; touch: boolean; keyboard: boolean };
type Page = { run: SkateSession; pins: Pins } & DeviceMode;
type Diagram = { move: Flick; pad: boolean; nose?: boolean };

function useDevice(run: SkateSession): Device {
  const coarse = useInputMode() === "coarse";
  return run.usingPad ? "pad" : run.usingKeyboard ? "keyboard" : coarse ? "touch" : "mouse";
}

function deviceMode(device: Device): DeviceMode {
  return { pad: device === "pad", touch: device === "touch", keyboard: device === "keyboard" };
}

function Pin({ active }: { active: boolean }) {
  return <svg viewBox="0 0 20 20" width="17" height="17" stroke="currentColor" strokeWidth="1.45"
    strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    <g transform={active ? undefined : "rotate(36 10 10)"}>
      <path d="M5.5 2h9v2L13 5v4l2.5 3h-11L7 9V5L5.5 4Z" fill={active ? "currentColor" : "none"} />
      <path d="M10 12v6" />
    </g>
  </svg>;
}

function PinButton({ name, pins }: { name: string; pins: Pins }) {
  const active = pins.pinned.some(hint => hint.name === name);
  const label = (active ? "Unpin " : "Pin ") + name;
  const full = !active && pins.pinned.length === pinLimit;
  return <button type="button" className={styles.pin} aria-label={label} aria-pressed={active} disabled={full}
    aria-current={pins.current === name || undefined}
    title={full ? "Unpin a trick to make room" : label} onClick={() => pins.toggle(name)}>
    <Pin active={active} />
  </button>;
}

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
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M-7 -6 0 0-7 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        transform={`translate(${endX} ${endY}) rotate(${angle})`} />
      <circle cx={x} cy={y} r="4.7" fill="currentColor" stroke="#090a0d" strokeWidth="2.3" />
    </g>
  </svg>;
}

const angles = { load: 90, left: 180, right: 0, kick: -135, heel: -45 };
function Sequence({ steps, nose }: { steps: readonly GuideStep[]; nose: boolean }) {
  const width = 19 * steps.length;
  return <svg className={styles.sequence} viewBox={`0 0 ${width} 22`} width={width} height="22" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {steps.map((step, i) => {
      const transform = step === "return" ? `scale(${steps[i - 1] === "left" ? 1 : -1} ${nose ? -1 : 1})`
        : `rotate(${angles[step] * (nose ? -1 : 1)})`;
      return <g key={i} transform={`translate(${9.5 + i * 19} 11) ${transform}`}>
        <path d={step === "return" ? "M-6 -5V-2Q-6 4 0 4H6M2 0 6 4 2 8"
          : i ? "M-6 0H6M1 -5 6 0 1 5" : "M-3 0H6M1 -5 6 0 1 5"} />
        {!i && <circle cx="-6.5" r="1.9" fill="currentColor" stroke="none" />}
      </g>;
    })}
  </svg>;
}

function Mark({ run, name }: { run: SkateSession; name: string }) {
  const done = run.book.landed.has(name);
  return <svg className={styles.mark} data-landed={done || undefined} width="14" height="14" viewBox="0 0 16 16"
    role="img" aria-label={name + (done ? " landed" : " to learn")}>
    {done ? <path d="m2.5 8 3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      : <circle cx="8" cy="8" r="3.75" stroke="currentColor" strokeWidth="1.4" fill="none" />}
  </svg>;
}

function keys(move: Flick | Combo[0], nose: boolean) {
  return [nose ? "I" : "K", ...flickKeys(move)].join(" ");
}

function Keys({ move, nose }: { move: Flick | Combo[0]; nose: boolean }) {
  const [hold, ...taps] = keys(move, nose).split(" ");
  const label = taps.length ? `Hold ${hold}, tap ${taps.join(" then ")}, then release ${hold}.` : "Tap " + hold;
  return <kbd className={styles.keySequence} role="img" aria-label={label}>
    <span>{hold}</span>{taps.map((key, index) => <span key={index}>{key}</span>)}
  </kbd>;
}

function Combinations({ run, pins, selection, select, keyboard }: {
  keyboard: boolean;
  run: SkateSession;
  pins: Pins;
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
          {ends.map(nose => {
            const label = nose ? noseName(name) : name;
            const progress = run.book.landed.has(label) ? "Landed" : "To learn";
            return <td key={String(nose)}>
              <div className={styles.cell}>
                <button type="button" className={styles.diagram} aria-controls="skate-combo-preview"
                  aria-pressed={selection.combo === combo && selection.nose === nose}
                  aria-label={label + ". " + (keyboard ? keys(move, nose) : describeSteps(route, nose)) + " " + progress}
                  onFocus={e => { if (e.currentTarget.matches(":focus-visible")) select(combo, nose); }}
                  onClick={() => select(combo, nose)}>
                  <span className={styles.end}>{nose ? "Nose" : "Tail"}</span>
                  {keyboard ? <Keys move={move} nose={nose} /> : <Sequence steps={route} nose={nose} />}
                  <Mark run={run} name={label} />
                </button>
                <PinButton pins={pins} name={label} />
              </div>
            </td>;
          })}
        </tr>;
      })}</tbody>
    </table>
    {!keyboard && <p>Hold the first direction to charge for triples. Keep the whole gesture in one motion.</p>}
  </>;
}

function Flips({ run, pins, pad, touch, keyboard }: Page) {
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
          {ends.map(nose => <td key={String(nose)}>
            <div className={styles.cell}>
              <div className={styles.diagram}>
                {keyboard ? <Keys move={move} nose={nose} /> : <Flick move={move} nose={nose} pad={pad} />}
                <Mark run={run} name={nose ? noseName(name) : name} />
              </div>
              <PinButton pins={pins} name={nose ? noseName(name) : name} />
            </div>
          </td>)}
        </tr>;
      })}</tbody>
    </table>
    <p>Pop off the nose for a nollie. Tail and nose landings count separately.</p>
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
  return <svg className={styles.contact} width="42" height="28" viewBox="0 0 44 28" aria-hidden="true" fill="none"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
    {slide ? <path transform={`translate(${x} 15)`} d="M-3 0H3V4H-3ZM0 4V9" stroke="currentColor" opacity=".58" />
      : <path d="M3 22H41" stroke="currentColor" opacity=".58" strokeWidth={manual ? 1 : 2} />}
    <g transform={`translate(22 ${y}) rotate(${angle})`}>
      <path d="M-19 -3Q-16 0 -12 0H12Q16 0 19 -3" stroke="currentColor" />
      {[-1, 1].map(side => <circle key={side} cx={side * 12} cy="4" r="2.5"
        stroke="currentColor" opacity={!slide && (centered || nose === (side > 0)) ? 1 : .45} />)}
      {slide && <path d={centered ? "M-4 0H4" : nose ? "M12 0Q16 0 19 -3" : "M-19 -3Q-16 0 -12 0"}
        stroke="currentColor" strokeWidth="3.5" />}
    </g>
  </svg>;
}

function TimingInput({ move, pad, touch, keyboard, compact }: { move: TimingMove; compact?: boolean } & DeviceMode) {
  const turn = pad ? "LS left or right" : touch ? "the stick sideways" : "A or D";
  const pop = keyboard ? <kbd>K</kbd> : <Flick move="ollie" pad={pad} />;
  const grip = keyboard ? "G" : pad ? "RT" : touch ? "Grind" : "RMB";
  if (compact) {
    const steer = pad ? "LS ↔" : touch ? "Stick ↔" : "A / D";
    switch (move) {
      case "spin": return <>{pop}Hold {steer}</>;
      case "fullSpin": return <>Ramp · hold {steer}</>;
      case "slide": return <>Tap {steer} in air</>;
      case "manual": return keyboard ? "W → S" : pad ? "Hold LT" : touch ? "Stick ↑ ↓" : "Hold RMB ↓";
      case "noseManual": return keyboard ? "S → W" : pad ? "LS ↓ ↑" : touch ? "Stick ↓ ↑" : "Hold RMB ↑";
      case "dropIn": return <>Lip · release {grip}</>;
      case "quarter": return <>{pop}At lip</>;
      case "stairs": return <>{pop}Clear 3 steps</>;
    }
    if (isContact(move)) return <>
      <ContactIcon move={move} />
      {move.endsWith("slide") ? "Across" : "Parallel"} · {grip}
    </>;
  }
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
    case "dropIn": return <>Ride straight up a quarter. Hold {grip} at the lip, then release.</>;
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

function Timing({ run, pins, pad, touch, keyboard }: Page) {
  return <>
    <p>While rolling or just before landing, tap ↑ then ↓ for a manual. Reverse the order for a nose manual. Release both directions.
      On rails, the contact point picks the trick. To aim in the air, {keyboard ? "hold I for nose or K for tail" :
        <>{pad ? "hold RS" : touch ? "swipe and hold" : "drag and hold LMB"} up for nose or down for tail</>}.</p>
    <table className={styles.timing}>
      <thead><tr><th>Move</th><th>How to land it</th><th aria-label="Landed" /><th aria-label="Pin" /></tr></thead>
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
          <td><PinButton pins={pins} name={name} /></td>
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

function Device({ device }: { device: Device }) {
  return <svg viewBox="0 0 22 22" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    {device === "keyboard" ? <>
      <rect x="1" y="4" width="20" height="14" rx="2" />
      <path d="M4 8h2m2 0h2m2 0h2m2 0h2M4 11h2m2 0h2m2 0h2m2 0h2M7 14h8" />
    </> : device === "pad" ? <>
      <circle cx="11" cy="11" r="9" />
      <circle cx="11" cy="11" r="5.3" />
      <path d="M9 10V8h2.5a1.8 1.8 0 0 1 0 3.6H9v2.5m2-2.5 2 2.5" />
    </> : device === "touch" ? <path d="M7 12V5a1.8 1.8 0 0 1 3.6 0v5l5 1a4 4 0 0 1 3 4v1a4 4 0 0 1-4 4h-4a6 6 0 0 1-4-2l-4-5a1.7 1.7 0 0 1 2.4-2.4L7 12Z" /> : <>
      <rect x="4" y="1.5" width="14" height="19" rx="6.5" />
      <path d="M11 1.5V10H4m7 0h7" />
      <path d="M10 3V9H5Q5 3 10 3" fill="currentColor" stroke="none" />
    </>}
  </svg>;
}

function QuickInput({ hint, mode }: { hint: Hint; mode: DeviceMode }) {
  if ("timing" in hint) return <TimingInput move={hint.timing} {...mode} compact />;
  if ("combo" in hint) {
    const [move, ...steps] = hint.combo;
    const route = ["load", ...steps] as const;
    return mode.keyboard ? <Keys move={move} nose={hint.nose} />
      : <span role="img" aria-label={describeSteps(route, hint.nose)}><Sequence steps={route} nose={hint.nose} /></span>;
  }
  return mode.keyboard ? <Keys move={hint.move} nose={hint.nose} />
    : <Flick move={hint.move} nose={hint.nose} pad={mode.pad} />;
}

const gestures = { mouse: "LMB", touch: "Swipe", pad: "RS", keyboard: "Keys" };

export function QuickTricks({ run }: { run: SkateSession }) {
  const device = useDevice(run);
  const mode = deviceMode(device);
  const rows = useMemo(() => ridingHints(run), [run]);
  const shortcut = mode.pad ? "Menu" : "P";
  return <aside className={styles.quick} aria-label="Quick tricks" data-device={device}>
    <div className={styles.action}>
      <span className={styles.source} role="img" aria-label={devices[device]}>
        <Device device={device} /><span>{gestures[device]}</span>
      </span>
      <button type="button" className={styles.open} aria-label={mode.touch ? "Tricks" : "Tricks " + shortcut}
        aria-expanded={false} aria-keyshortcuts="P" onClick={event => {
          if (event.detail) run.selectDevice("pointer");
          run.togglePause();
        }}>
        <span>Tricks</span>{!mode.touch && <> <kbd>{shortcut}</kbd></>}
      </button>
    </div>
    <ul>{rows.map(({ hint, pinned }) =>
      <li key={hint.name} data-pinned={pinned || undefined} data-detailed={!("move" in hint) || undefined}>
        <span className={styles.name}>
          {pinned && <Pin active />}
          {"combo" in hint && hint.nose
            ? <span className={styles.nollie}>Nollie <span>{FLIPS[hint.combo[0]].name}</span></span>
            : hint.name}
        </span>
        <span className={styles.input}><QuickInput hint={hint} mode={mode} /></span>
      </li>)}</ul>
  </aside>;
}

function step(row: number, direction: number, count: number) {
  return (row + direction + count) % count;
}

function bindGuide(pad: SkateSession["pad"], body: HTMLDivElement, actions?: Pick<SkateSession["pad"], "choose" | "pin">) {
  let last = 0;
  pad.choose = actions?.choose;
  pad.pin = actions?.pin;
  pad.scroll = (direction, now) => {
    body.scrollBy(0, direction * Math.min(40, now - last) * .46);
    last = now;
  };
  return () => {
    pad.scroll = undefined;
    pad.choose = undefined;
    pad.pin = undefined;
  };
}

export function Guide({ run }: { run: SkateSession }) {
  const page = run.guide;
  const detected = useDevice(run);
  const controller = detected === "pad";
  const [choice, setChoice] = useState<{ source: Device; view: Device }>();
  if (choice && choice.source !== detected) setChoice(undefined);
  const device = choice?.view ?? detected;
  const mode = deviceMode(device);
  const [flip, setFlip] = useState({ row: 0, nose: false });
  const [timing, setTiming] = useState(0);
  const [selection, setSelection] = useState<Selection>(() => ({
    combo: combos.find(([move]) => move === "tre") ?? combos[0], nose: false, take: 0,
  }));
  function select(combo: Combo, nose: boolean) {
    setSelection(previous => ({ combo, nose, take: previous.take + 1 }));
  }
  const body = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const { pinned, toggle } = usePins(run);
  const [manager, setManager] = useState<{ page: number; index: number }>();
  if (manager && manager.page !== page) setManager(undefined);
  const managing = !!manager;
  const target = page === 0 ? moveLabel(flicks[flip.row], flip.nose)
    : page === 1 ? moveLabel(selection.combo[0], selection.nose)
    : page === 2 ? lines[timing][0] : undefined;
  const slot = manager && (pinned[manager.index] ?? pinned[0]);
  const current = controller && target ? slot?.name ?? target : undefined;
  const pins = { pinned, toggle, current: slot ? undefined : current };
  const unpin = !!slot || pinned.some(hint => hint.name === target);
  const full = !unpin && pinned.length === pinLimit;

  const choose = useEffectEvent((x: number, y: number) => {
    if (slot) {
      setManager(x ? undefined : { page, index: step(pinned.indexOf(slot), y, pinned.length) });
      return;
    }
    if (page === 0) setFlip(previous => ({
      row: step(previous.row, y, flicks.length),
      nose: x ? x > 0 : previous.nose,
    }));
    if (page === 1) setSelection(previous => ({
      combo: combos[step(combos.indexOf(previous.combo), y, combos.length)],
      nose: x ? x > 0 : previous.nose,
      take: previous.take + 1,
    }));
    if (page === 2) setTiming(previous => step(previous, y, lines.length));
  });
  const pin = useEffectEvent(() => {
    if (!target) return;
    if (full) {
      setManager({ page, index: 0 });
      return;
    }
    toggle(slot?.name ?? target);
    setManager(undefined);
  });

  useLayoutEffect(() => {
    activeTab.current?.focus({ preventScroll: true });
  }, [page]);
  useLayoutEffect(() => {
    if (!managing || controller) return;
    body.current?.scrollTo(0, 0);
    body.current?.querySelector<HTMLButtonElement>("#skate-pinned-tricks button")?.focus({ preventScroll: true });
  }, [managing, controller]);
  useLayoutEffect(() => bindGuide(run.pad, body.current!, page === 3 ? undefined : {
    choose: (x, y) => choose(x, y),
    pin: () => pin(),
  }), [run, page]);
  useLayoutEffect(() => {
    if (!current) return;
    const button = body.current?.querySelector('[aria-current=true]');
    (button?.closest(page === 2 ? "tr" : "td") ?? button)?.scrollIntoView({ block: "nearest" });
  }, [current, page, managing, pinned]);
  return <section className={styles.guide} aria-label="Trick list" data-device={detected}
    onPointerDownCapture={() => { if (run.usingPad) run.selectDevice("pointer"); }}>
    <header>
      <h2>Trick list</h2>
      <span>{run.book.landed.size} / {run.book.size} landed</span>
      <button type="button" className={styles.count} aria-live="polite" aria-atomic="true" aria-expanded={managing}
        aria-controls={managing ? "skate-pinned-tricks" : undefined} title="Manage pinned tricks"
        onClick={() => setManager(managing ? undefined : { page, index: 0 })}>
        <Pin active={!!pins.pinned.length} />
        {pins.pinned.length} / {pinLimit} <span>pinned</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="m1 3 4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" />
        </svg>
      </button>
      <button type="button" className={styles.close} aria-label="Close trick list" title="Resume" onClick={run.togglePause}>×</button>
    </header>
    <div className={styles.navigation}>
      <div className={styles.tabs} role="group" aria-label="Trick list pages">
        {pages.map((title, index) => <button type="button" key={title} ref={page === index ? activeTab : null}
          aria-pressed={page === index} aria-label={title} onClick={() => run.showGuide(index)}>{title}</button>)}
      </div>
      <div className={styles.devices} role="group" aria-label="Show controls for">
        {(Object.keys(devices) as Device[]).map(id => <button type="button" key={id} aria-label={devices[id]}
          aria-pressed={device === id} onClick={() => setChoice({ source: detected, view: id })}>
          <Device device={id} /><span>{devices[id]}</span>
        </button>)}
      </div>
    </div>
    {page === 1 && <ComboPreview selection={selection} pad={mode.pad} keyboard={mode.keyboard}
      replay={() => select(selection.combo, selection.nose)} />}
    <div key={page} ref={body} className={styles.guideBody} role="region" aria-label={pages[page]} tabIndex={0}>
      {managing && <div className={styles.pinned} id="skate-pinned-tricks" role="group" aria-label="Pinned tricks">
        <p>{pins.pinned.length ? "Choose a trick to unpin it." : "Pin up to four tricks to see their inputs while riding."}</p>
        {pins.pinned.map(({ name }) => <button type="button" key={name} aria-current={current === name || undefined} onClick={() => {
          pins.toggle(name);
          body.current?.focus({ preventScroll: true });
        }} aria-label={"Remove " + name + " from quick tricks"}>{name} ×</button>)}
      </div>}
      {page === 0 ? <Flips run={run} pins={pins} {...mode} />
        : page === 1 ? <Combinations keyboard={mode.keyboard} run={run} pins={pins} selection={selection} select={select} />
        : page === 2 ? <Timing run={run} pins={pins} {...mode} /> : <Controls {...mode} />}
    </div>
    <footer>
      <button type="button" onClick={run.togglePause} aria-label={controller ? "Resume A / ×" : detected === "touch" ? "Resume" : "Resume P"}
        aria-keyshortcuts="P">Resume <kbd>{controller ? "A / ×" : "P"}</kbd></button>
      <button type="button" aria-label="Start over" onClick={() => {
        run.game.clearCheckpoint();
        run.game.reset();
        run.togglePause();
      }}>Start over</button>
      <button type="button" onClick={run.leave} aria-label={controller ? "Exit B / ○" : detected === "touch" ? "Exit" : "Exit Esc"}
        aria-keyshortcuts="Escape">Exit <kbd>{controller ? "B / ○" : "Esc"}</kbd></button>
    </footer>
    <small>{controller ? <>
      {current && <span aria-live="polite" aria-atomic="true">
        <span className={styles.spoken}>{current}. </span>
        {slot ? "↑ ↓ Pick · ← Back" : page === 2 ? "D-pad ↕ Trick" : "D-pad ↕ Trick · ↔ Tail / nose"}
        {" · "}{full ? "Full · X / □ Manage pins" : unpin ? "X / □ Unpin" : "X / □ Pin"} · </span>}
      <span>LB / RB Page · LS Scroll</span>
    </> : detected === "touch" ? "Pin tricks to see them while riding" : "← / → to change page · Pin tricks to see them while riding"}</small>
  </section>;
}
