import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MANUAL_TRICKS, RAIL_TRICKS } from "@/config/skateGrind";
import { useInputMode } from "@/hooks/useInputMode";
import { lines } from "@/lib/skate/book";
import { moveLabel } from "@/lib/skate/gesture";
import { combos, describeGesture, flicks, guideDevice, moveOf, type Device, type Gesture } from "@/lib/skate/guide";
import { flickKeys } from "@/lib/skate/keyboard";
import type { SkateSession } from "@/lib/skate/session";
import { keyInstructions, Keys, Stroke, TrickPreview } from "./ComboPreview";
import { ends, pinLimit, ridingHints, usePins, type Hint } from "./guidePins";
import { MouseButton, RideKey } from "./RideKeys";
import styles from "./guide.module.css";

const pages = ["Flips", "Combos", "Timing", "Controls"];
type Pins = ReturnType<typeof usePins> & { current?: string };
type Page = { run: SkateSession; pins: Pins; device: Device };
type Selection = { row: number; nose: boolean; take: number };

function useDevice(run: SkateSession) {
  return guideDevice(run.usingPad, run.usingKeyboard, useInputMode() === "coarse");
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

function Mark({ run, name }: { run: SkateSession; name: string }) {
  const done = run.book.landed.has(name);
  return <svg className={styles.mark} data-landed={done || undefined} width="14" height="14" viewBox="0 0 16 16"
    role="img" aria-label={name + (done ? " landed" : " to learn")}>
    {done ? <path d="m2.5 8 3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      : <circle cx="8" cy="8" r="3.75" stroke="currentColor" strokeWidth="1.4" fill="none" />}
  </svg>;
}

function GestureInput({ gesture, nose, device }: { gesture: Gesture; nose: boolean; device: Device }) {
  return <>
    <Stroke gesture={gesture} nose={nose} device={device} />
    {device === "keyboard" && <Keys move={moveOf(gesture)} nose={nose} />}
  </>;
}

function MoveList({ run, pins, device, gestures, selection, select }: Page & {
  gestures: readonly Gesture[];
  selection: Selection;
  select: (row: number, nose: boolean) => void;
}) {
  const pad = device === "pad";
  return <>
    <p>{pad ? "Start at the center ring. Hold the first direction to charge, flick to the dot and let the right stick spring back."
      : device === "touch" ? "Touch an open spot. Hold to charge, then swipe from the ring to the dot and lift."
      : "Hold the left mouse button, draw from the ring to the dot and release. On keys, hold K or I, tap the other keys in order and release."}</p>
    <table className={styles.moves}>
      <thead><tr><th>Pick a move</th><th>Tail</th><th>Nose</th></tr></thead>
      <tbody>{gestures.map((gesture, row) => {
        const move = moveOf(gesture);
        return <tr key={move}>
          <th scope="row">{moveLabel(move, false)}</th>
          {ends.map(nose => {
            const name = moveLabel(move, nose);
            const progress = run.book.landed.has(name) ? "Landed" : "To learn";
            const shortcut = device === "keyboard" ? " " + keyInstructions(move, nose) : "";
            return <td key={String(nose)}>
              <div className={styles.cell}>
                <button type="button" className={styles.diagram} aria-controls="skate-trick-preview"
                  aria-pressed={selection.row === row && selection.nose === nose}
                  aria-label={name + ". " + describeGesture(gesture, pad, nose) + shortcut + " " + progress}
                  onFocus={event => { if (event.currentTarget.matches(":focus-visible")) select(row, nose); }}
                  onClick={() => select(row, nose)}>
                  <span className={styles.end}>{nose ? "Nose" : "Tail"}</span>
                  <GestureInput gesture={gesture} nose={nose} device={device} />
                  <Mark run={run} name={name} />
                </button>
                <PinButton pins={pins} name={name} />
              </div>
            </td>;
          })}
        </tr>;
      })}</tbody>
    </table>
    <p>{gestures === flicks ? "A pop off the nose is a nollie. Tail and nose landings count separately."
      : device === "keyboard" ? "Charge longer for triples. Tap each key in order, including repeats."
      : "Charge longer for triples. Finish with a sharp flick."}</p>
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

function ManualBinding({ device, nose, compact }: { device: Device; nose: boolean; compact?: boolean }) {
  if (device === "touch") return nose ? "Tap stick down, then up" : "Hold Manual";
  if (device === "pad") return <><RideKey pad>LS</RideKey> Firmly {nose ? "up" : "down"}</>;
  return <>{nose && <><RideKey>Shift</RideKey> {compact ? "+" : "first · "}</>}Hold <MouseButton right /> or <RideKey>G</RideKey></>;
}

function Lip({ device }: { device: Device }) {
  return device === "touch" ? "Lip" : <RideKey pad={device === "pad"}>{device === "pad" ? "RT" : "E"}</RideKey>;
}

function TimingInput({ move, device, compact }: { move: TimingMove; device: Device; compact?: boolean }) {
  const turn = device === "pad" ? <><RideKey pad>LS</RideKey> sideways</>
    : device === "touch" ? "stick sideways" : <><RideKey>A</RideKey> or <RideKey>D</RideKey></>;
  if (move === "manual" || move === "noseManual") return <ManualBinding device={device} nose={move === "noseManual"} compact={compact} />;
  if (compact && isContact(move)) return <>
    <ContactIcon move={move} />{move.endsWith("slide") ? "Across rail" : "Along rail"}
  </>;
  switch (move) {
    case "spin": return <>Pop · hold {turn}</>;
    case "fullSpin": return <>Ramp · hold {turn}</>;
    case "slide": return <>Tap {turn} in air</>;
    case "grind": return "Land parallel with both trucks on the rail";
    case "nosegrind": return "Land parallel, front truck first";
    case "fiveO": return "Land parallel, rear truck first";
    case "boardslide": return "Turn across the rail and land on the center of the deck";
    case "noseslide": return "Turn across and catch the rail under the nose";
    case "tailslide": return "Turn across and catch the rail under the tail";
    case "stairs": return compact ? "Pop over 3 steps" : "Clear the three steps beside the hubba";
    case "dropIn": return compact ? <>Release <Lip device={device} /> at lip</>
      : <>Ride straight up a quarter. Hold <Lip device={device} /> at the lip, then release.</>;
    case "quarter": return "Pop or flip at the lip";
    default: return <>
      <Stroke gesture="ollie" device={device} />
      {device === "keyboard" && <RideKey>K</RideKey>}
      <span className={styles.wait}>At peak</span>
      <Stroke gesture={move} device={device} />
      {device === "keyboard" && <RideKey>{flickKeys(move)}</RideKey>}
    </>;
  }
}

function Timing({ run, pins, device }: Page) {
  return <>
    <p>Rails and ledges catch automatically. Above a ramp, hold {device === "pad" ? "RT" : device === "touch" ? "Lip" : "the right mouse button or G"} to grind the lip.
      To pick a truck, {device === "pad"
      ? "hold the right stick up to aim the nose or down to aim the tail."
      : device === "touch" ? "swipe up for the nose or down for the tail and hold."
      : "hold I to aim the nose or K to aim the tail. With the left mouse button held, drag up for the nose or down for the tail."}</p>
    <table className={styles.timing}>
      <thead><tr><th>Move</th><th>How to land it</th><th aria-label="Landed" /><th aria-label="Pin" /></tr></thead>
      <tbody>{lines.map(([name, move]) =>
        <tr key={name}>
          <th scope="row">{name}{isContact(move) && <span className={styles.points}>
            {contacts[move].points} pts
          </span>}</th>
          <td><div>
            {isContact(move) && <ContactIcon move={move} />}
            <TimingInput move={move} device={device} />
          </div></td>
          <td><Mark run={run} name={name} /></td>
          <td><PinButton pins={pins} name={name} /></td>
        </tr>)}</tbody>
    </table>
    <p>Keep the deck between the red ends with {device === "keyboard" ? "W and S" : "small up and down stick movements"}.
      Tap left or right to leave a rail. {device === "keyboard" ? "Flick or tap K or I" : "Flick"} to pop out.</p>
  </>;
}

function Control({ action, children }: { action: string; children: ReactNode }) {
  return <div><dt>{action}</dt><dd>{children}</dd></div>;
}

function Controls({ device }: { device: Device }) {
  const pad = device === "pad";
  const touch = device === "touch";
  function key(label: string) {
    return <RideKey pad={pad}>{label}</RideKey>;
  }
  return <>
    <p>{pad ? "Steer with the left stick. Move it firmly down for a manual or up for a nose manual. Flick the right stick for tricks."
      : touch ? "Steer with the stick. Swipe anywhere outside the buttons to pop."
      : "Ride with WASD or the arrow keys. Drag with the left mouse button or hold K or I, tap the trick keys in order and release. For a nose manual, hold Shift before pressing G or the right mouse button."}</p>
    <dl>
      <Control action="Ride">{pad ? <>Hold {key("A / ×")}</> : touch ? "Stick up" : <>Hold {key("W")}</>}</Control>
      <Control action="Extra push">{touch ? "Tap stick up" : <>Tap {key(pad ? "A / ×" : "W")}</>}</Control>
      {!pad && <Control action="Reverse">{touch ? "Stick down" : key("S")}</Control>}
      <Control action="Turn / spin">{pad ? <>{key("LS")} left / right</> : touch ? "Stick left / right" : <>{key("A")} {key("D")}</>}</Control>
      <Control action="Swap ends">{touch ? "Tap Swap ends" : <>Tap {key(pad ? "Y / △" : "Shift")}</>}</Control>
      <Control action="Crouch / pump">Hold / release {touch ? "Crouch" : key(pad ? "RB" : "Space")}</Control>
      {!touch && <Control action="Brake / slide">{pad ? key("LB") : <>{key("W")} + {key("S")}</>}</Control>}
      <Control action="Pop / flip">{pad ? <>Flick {key("RS")}</> : touch ? "Swipe" : <>Drag <MouseButton /> or use keys</>}</Control>
      {device === "keyboard" && <>
        <Control action="Pop tail / nose">{key("K")} {key("I")}</Control>
        <Control action="Kick / heel">{key("J")} {key("L")}</Control>
        <Control action="Shove / frontside">{key("U")} {key("O")}</Control>
      </>}
      <Control action="Grind / slide">Land on a rail or ledge</Control>
      <Control action="Exit ramp">Hold {touch ? "Crouch" : key(pad ? "RB" : "Space")} over lip</Control>
      <Control action="Grind lip">Hold {pad || touch ? <Lip device={device} /> : <><MouseButton right /> or {key("G")}</>} in air</Control>
      <Control action="Stall / wallride">Hold <Lip device={device} /></Control>
      <Control action="Drop in">Release <Lip device={device} /> at lip</Control>
      <Control action="Manual"><ManualBinding device={device} nose={false} /></Control>
      <Control action="Nose manual"><ManualBinding device={device} nose /></Control>
      <Control action="Balance">{pad ? <>{key("LS")} up / down</> : touch ? "Stick up / down" : <>{key("W")} {key("S")}</>}</Control>
      <Control action="Leave rail">{pad ? <>Tap {key("LS")} sideways</> : touch ? "Tap stick sideways" : <>Tap {key("A")} or {key("D")}</>}</Control>
      <Control action="Set manual down">{pad ? key("LB") : touch ? "Release Manual" : <>Release <MouseButton right /> or {key("G")}</>}</Control>
      <Control action="Zoom CRT">{touch ? "Tap Zoom CRT" : key(pad ? "R3" : "C")}</Control>
      <Control action="Set / clear marker">{touch ? "Tap Marker" : key(pad ? "L3" : "F")}</Control>
      <Control action="Retry">{touch ? "Tap Retry" : key(pad ? "View" : "R")}</Control>
      <Control action="Trick list">{touch ? "Tap Tricks" : key(pad ? "Menu" : "P")}</Control>
      <Control action="Exit">{pad ? <>{key("Menu")} then {key("B / ○")}</> : touch ? "Tap ×" : key("Esc")}</Control>
    </dl>
    <p>Ride up a ramp or bowl at speed. Without a grind or exit input, you’ll land back on the ramp.
      Release crouch in the bottom curve for a speed boost.
      Retry takes you to the last safe spot or the red X if you set a marker.</p>
  </>;
}

function QuickInput({ hint, device }: { hint: Hint; device: Device }) {
  if ("timing" in hint) return <TimingInput move={hint.timing} device={device} compact />;
  return <GestureInput gesture={"combo" in hint ? hint.combo : hint.move} nose={hint.nose} device={device} />;
}

export function QuickTricks({ run }: { run: SkateSession }) {
  const device = useDevice(run);
  const rows = useMemo(() => ridingHints(run), [run]);
  const shortcut = device === "pad" ? "Menu" : "P";
  return <aside className={styles.quick} aria-label="Quick tricks" data-device={device}>
    <div className={styles.action}>
      <span className={styles.source}>
        {device === "keyboard" ? <><MouseButton /> or keys</> : device === "pad" ? <><RideKey pad>RS</RideKey> Flick</> : "Swipe"}
      </span>
      <button type="button" className={styles.open} aria-label={device === "touch" ? "Tricks" : "Tricks " + shortcut}
        aria-expanded={false} aria-keyshortcuts="P" onClick={event => {
          if (event.detail) run.selectDevice("pointer");
          run.togglePause();
        }}>
        {device !== "touch" && <RideKey pad={device === "pad"}>{shortcut}</RideKey>}Tricks
      </button>
    </div>
    <ul>{rows.map(({ hint, pinned }) =>
      <li key={hint.name} data-pinned={pinned || undefined} data-detailed={!("move" in hint) || undefined}>
        <span className={styles.name}>
          {pinned && <Pin active />}
          {hint.name}
        </span>
        <span className={styles.input}><QuickInput hint={hint} device={device} /></span>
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
  const device = useDevice(run);
  const controller = device === "pad";
  const [flip, setFlip] = useState<Selection>({ row: 0, nose: false, take: 0 });
  const [combo, setCombo] = useState<Selection>({ row: combos.findIndex(([move]) => move === "tre"), nose: false, take: 0 });
  const [timing, setTiming] = useState(0);
  const gestures = page === 0 ? flicks : combos;
  const selection = page === 0 ? flip : combo;
  const setSelection = page === 0 ? setFlip : setCombo;
  const gesture = gestures[selection.row];
  function select(row: number, nose: boolean) {
    setSelection(previous => ({ row, nose, take: previous.take + 1 }));
  }
  const body = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const { pinned, toggle } = usePins(run);
  const [manager, setManager] = useState<{ page: number; index: number }>();
  if (manager && manager.page !== page) setManager(undefined);
  const managing = !!manager;
  const target = page < 2 ? moveLabel(moveOf(gesture), selection.nose)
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
    if (page < 2) setSelection(previous => ({
      row: step(previous.row, y, gestures.length),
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
  return <section className={styles.guide} aria-label="Trick list" data-device={device}
    onClick={event => { if (event.detail) run.selectDevice("pointer"); }}>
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
    </div>
    {page < 2 && <TrickPreview gesture={gesture} nose={selection.nose} device={device} take={selection.take}
      replay={() => select(selection.row, selection.nose)} />}
    <div key={page} ref={body} className={styles.guideBody} role="region" aria-label={pages[page]} tabIndex={0}>
      {managing && <div className={styles.pinned} id="skate-pinned-tricks" role="group" aria-label="Pinned tricks">
        <p>{pins.pinned.length ? "Choose a trick to unpin it." : "Pin up to four tricks to see their inputs while riding."}</p>
        {pins.pinned.map(({ name }) => <button type="button" key={name} aria-current={current === name || undefined} onClick={() => {
          pins.toggle(name);
          body.current?.focus({ preventScroll: true });
        }} aria-label={"Remove " + name + " from quick tricks"}>{name} ×</button>)}
      </div>}
      {page < 2 ? <MoveList run={run} pins={pins} device={device} gestures={gestures} selection={selection} select={select} />
        : page === 2 ? <Timing run={run} pins={pins} device={device} /> : <Controls device={device} />}
    </div>
    <footer>
      <button type="button" onClick={run.togglePause} aria-label={controller ? "Resume A / ×" : device === "touch" ? "Resume" : "Resume P"}
        aria-keyshortcuts="P">Resume {device !== "touch" && <RideKey pad={controller}>{controller ? "A / ×" : "P"}</RideKey>}</button>
      {run.lesson ? <>
        <button type="button" onClick={run.replayLesson}>Replay</button>
        <button type="button" onClick={run.skipLesson}>Skip</button>
      </> : <>
        <button type="button" onClick={() => run.startLesson()}>Tutorial</button>
        <button type="button" aria-label="Start over" onClick={() => {
          run.game.clearCheckpoint();
          run.game.reset();
          run.togglePause();
        }}>Start over</button>
      </>}
      <button type="button" onClick={run.leave} aria-label={controller ? "Exit B / ○" : device === "touch" ? "Exit" : "Exit Esc"}
        aria-keyshortcuts="Escape">Exit {device !== "touch" && <RideKey pad={controller}>{controller ? "B / ○" : "Esc"}</RideKey>}</button>
    </footer>
    <small>{controller ? <>
      {current && <span aria-live="polite" aria-atomic="true">
        <span className={styles.spoken}>{current}. </span>
        {slot ? "Up / down to pick · Left to go back" : page === 2 ? "D-pad up / down" : "D-pad up / down · Left tail / right nose"}
        {" · "}{full ? "Full · X / □ Manage pins" : unpin ? "X / □ Unpin" : "X / □ Pin"} · </span>}
      <span>LB / RB Page · LS Scroll</span>
    </> : device === "touch" ? "Pin tricks to see them while riding" : "Left / right arrows change page · Pin tricks to see them while riding"}</small>
  </section>;
}
