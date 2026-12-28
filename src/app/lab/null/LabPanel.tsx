"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { LabSession } from "@/games/null/api";
import { cues, type Cue } from "@/games/null/audio/index";
import { cardNames, cardSpec, processes, processNames, title, type CardName, type ProcessName } from "@/games/null/content/catalog";
import { encounterSpec, protocolNames, protocols, type Protocol } from "@/games/null/content/protocols";
import { strainNames, type Strain } from "@/games/null/content/strains";
import { handOf } from "@/games/null/engine/battle";
import { newRun } from "@/games/null/engine/run";
import { payload } from "@/games/null/engine/transaction";
import type { GameEvent, Mode, RunState } from "@/games/null/engine/types";
import { encode, type Settings } from "@/games/null/saves/storage";
import { builds, fight, insertCard, installProcess, replayWithSnapshots, testResult, type Build } from "./labTools";
import { preset, presets, setCycle, type Preset, type Scenario } from "./presets";
import styles from "./panel.module.css";

type Snapshot = ReturnType<LabSession["inspect"]>;
type Action = (perform: () => string | void) => void;
type Edit = (change: (draft: RunState) => string) => void;
const sections = ["Run", "Edit", "Tests", "A/V", "Inspect"] as const;
const buildNames = Object.keys(builds) as (keyof typeof builds)[];
const views = ["Queue", "Events", "State", "Commands", "Event JSON"] as const;

function Picker<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={event => onChange(event.target.value as T)}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

function Editor({ state, edit }: { state: RunState; edit: Edit }) {
  const [kind, setKind] = useState<CardName>("INJECT");
  const [selection, setChip] = useState<ProcessName>();
  const available = processNames.filter(name => !state.slots.some(p => p?.kind === name));
  const chip = selection && available.includes(selection) ? selection : available[0];
  const battle = state.phase === "battle" ? state.battle : null;
  const hand = handOf(state);
  const spec = cardSpec({ kind, id: "" });
  const firstFree = Math.max(0, state.slots.indexOf(null));
  const openSlot = battle?.hand.indexOf(null) ?? -1;

  return (
    <>
      <form className={styles.group} key={[state.seed, state.seq, state.credits, battle?.cpu, battle?.cycle].join("/")}
        onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          edit(draft => {
            draft.credits = Number(fields.get("credits"));
            const b = draft.battle;
            if (b && battle) {
              const cycle = Number(fields.get("cycle"));
              if (cycle !== b.cycle) setCycle(draft, cycle);
              b.cpu = Number(fields.get("cpu"));
              b.capacity = Math.max(b.cpu, b.capacity);
              b.base = BigInt(String(fields.get("base")));
              b.mult = BigInt(String(fields.get("mult")));
              b.threshold = BigInt(String(fields.get("threshold")));
              if (!b.threshold) throw new Error("Threshold must be positive.");
            }
            return "Stats applied.";
          });
        }}>
        <div className={styles.row}>
          <label>Credits<input name="credits" type="number" min="0" max="999999999" required defaultValue={state.credits} /></label>
          {battle && <>
            <label>CPU<input name="cpu" type="number" min="0" max="999" required defaultValue={battle.cpu} /></label>
            <label>Cycle / {battle.limit}<input name="cycle" type="number" min="1" max={battle.limit} required defaultValue={battle.cycle} /></label>
          </>}
        </div>
        {battle && <div className={styles.row}>
          {(["base", "mult", "threshold"] as const).map(field => (
            <label key={field}>{field}
              <input name={field} inputMode="numeric" pattern="[0-9]+" maxLength={128} required defaultValue={String(battle[field])} />
            </label>
          ))}
        </div>}
        <button type="submit">Apply stats</button>
      </form>

      <form className={styles.group} onSubmit={event => {
        event.preventDefault();
        const slot = Number(new FormData(event.currentTarget).get("slot"));
        edit(draft => insertCard(draft, kind, slot));
      }}>
        <div className={styles.row}>
          <Picker label={"Function (" + state.deck.length + ")"} value={kind} options={cardNames} onChange={setKind} />
          {battle && <label>Hand slot
            <select name="slot" key={battle.hand.join()} defaultValue={openSlot < 0 ? battle.hand.length - 1 : openSlot}>
              {hand.map((card, i) => <option key={i} value={i}>{i + 1} {card ? title(card) : "EMPTY"}</option>)}
            </select>
          </label>}
        </div>
        <p>{spec.cpu} CPU / {spec.ram} RAM &middot; {spec.detail}</p>
        <div className={styles.row}>
          <button type="button" onClick={() => edit(draft => insertCard(draft, kind))}>Add to deck</button>
          {battle && <button type="submit">Deal to hand</button>}
        </div>
        {battle && <p>Deal adds a card, returns the old one to the draw pile and tops up CPU if needed.</p>}
      </form>

      <form className={styles.group} onSubmit={event => {
        event.preventDefault();
        const port = Number(new FormData(event.currentTarget).get("port"));
        edit(draft => installProcess(draft, chip, port));
      }}>
        <div className={styles.row}>
          <Picker label="Process" value={chip} options={available} onChange={setChip} />
          <label>Resident port
            <select name="port" key={state.slots.map(p => p?.id).join()} defaultValue={firstFree}>
              {state.slots.map((p, i) => <option key={i} value={i}>{i + 1} {p ? title(p) : "EMPTY"}</option>)}
            </select>
          </label>
        </div>
        <p>{processes[chip].detail}</p>
        <button type="submit">Install process</button>
      </form>
    </>
  );
}

function Output({ game, settings, act }: { game: LabSession; settings: Settings; act: Action }) {
  const [cue, setCue] = useState<Cue>("card-play");
  const configure = (patch: Partial<Settings>) => act(() => game.configure(patch));
  const silent = settings.muted || !settings.volume;
  return (
    <>
      <div className={styles.group}>
        <label>Animation speed
          <select value={settings.speed} onChange={e => configure({ speed: Number(e.target.value) as Settings["speed"] })}>
            <option value="1">1x / Normal</option>
            <option value="2">2x / Fast</option>
            <option value="0">Skip animations</option>
          </select>
        </label>
        <label>CRT intensity / {Math.round(settings.crt * 100)}%
          <input type="range" min="0" max="100" value={Math.round(settings.crt * 100)}
            onChange={event => configure({ crt: event.target.valueAsNumber / 100 })} />
        </label>
        <div className={styles.row}>
          <label className={styles.check}><input type="checkbox" checked={settings.reduced}
            onChange={e => configure({ reduced: e.target.checked })} />Reduce motion</label>
          <label className={styles.check}><input type="checkbox" checked={settings.contrast}
            onChange={e => configure({ contrast: e.target.checked })} />High contrast</label>
        </div>
      </div>
      <div className={styles.group}>
        <label>Volume / {Math.round(settings.volume * 100)}%
          <input type="range" min="0" max="100" value={Math.round(settings.volume * 100)}
            onChange={event => configure({ volume: event.target.valueAsNumber / 100 })} />
        </label>
        <label className={styles.check}><input type="checkbox" checked={settings.muted}
          onChange={e => configure({ muted: e.target.checked })} />Mute audio</label>
        <Picker label="Sound effect" value={cue} options={cues} onChange={setCue} />
        <button type="button" disabled={silent} onClick={() => act(() => game.listen(cue))}>Play sound</button>
        {silent && <p>Unmute and raise the volume to listen.</p>}
      </div>
    </>
  );
}

function eventLog(events: GameEvent[]) {
  return events.map(event => {
    const delta = payload(event.after) !== payload(event.before) ? " > " + payload(event.after) : "";
    return "#" + event.seq + " " + event.kind + " / " + event.source + "\n" + event.message + delta;
  }).join("\n\n");
}

function Inspector({ game, snapshot, update, act }: {
  game: LabSession;
  snapshot: Snapshot;
  update: (snapshot: Snapshot) => void;
  act: Action;
}) {
  const [view, setView] = useState<(typeof views)[number]>("Queue");
  const { queue, events, state, quality } = snapshot;
  useEffect(() => {
    if (view !== "Queue") return;
    const timer = window.setInterval(() => {
      if (!document.hidden) update(game.inspect());
    }, 250);
    return () => window.clearInterval(timer);
  }, [game, update, view]);

  function replayRun() {
    const current = game.inspect().state;
    if (!current) throw new Error("No run to replay.");
    game.replay(replayWithSnapshots(current));
    return "Replayed " + current.history.length + " commands.";
  }

  return (
    <>
      <div className={styles.group}>
        <div className={styles.row}>
          <button type="button" onClick={() => act(() => game.pause())}>Pause</button>
          <button type="button" onClick={() => act(() => game.resume())}>Resume</button>
          <button type="button" onClick={() => act(() => game.skip())}>Skip</button>
        </div>
        <div className={styles.row}>
          <Picker label="Inspect" value={view} options={views} onChange={next => { update(game.inspect()); setView(next); }} />
          <button type="button" onClick={() => update(game.inspect())}>Refresh</button>
        </div>
        <p>{quality} / {events.length} events / {queue.length} pending</p>
        <pre key={view} tabIndex={0} aria-label={view}>
          {view === "Queue" ? eventLog(queue) || "Queue empty." : view === "Events" ? eventLog(events) || "No events."
            : encode(view === "State" ? state : view === "Commands" ? state?.history ?? [] : events, 2)}
        </pre>
      </div>
      <div className={styles.group}>
        <button type="button" disabled={!state} onClick={() => act(replayRun)}>Replay seed + commands</button>
        <button type="button" disabled={!state || !events.length} onClick={() => act(() => game.replay())}>Replay events</button>
      </div>
    </>
  );
}

export function LabPanel({ game, canvasRef }: { game: LabSession; canvasRef: RefObject<HTMLCanvasElement | null> }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [section, setSection] = useState<(typeof sections)[number]>("Run");
  const [seedInput, setSeed] = useState<string>();
  const [modeInput, setMode] = useState<Mode>();
  const [strainInput, setStrain] = useState<Strain>();
  const [scenario, setScenario] = useState<Preset>("SCANNER FIXED");
  const [opponent, setOpponent] = useState<Protocol>("SCANNER");
  const [build, setBuild] = useState<Build>("Standard");
  const [notice, setNotice] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [initial, setInitial] = useState<Scenario>();
  const returnTo = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const open = !!snapshot;
  const state = snapshot?.state;
  const seed = seedInput ?? state?.seed ?? "HALO-04";
  const mode = modeInput ?? state?.mode ?? "signal";
  const strain = strainInput ?? state?.strain ?? "CLASSIC";
  const activeBuild = opponent === "ROOT" ? "Infinite loop" : build;

  const close = useCallback(() => {
    game.resume();
    setSnapshot(null);
    setNotice("");
    setConfirmReset(false);
  }, [game]);

  useLayoutEffect(() => {
    const node = panel.current;
    const canvas = canvasRef.current;
    const surface = canvas?.parentElement;
    if (!node || !surface || !open) return;
    if (!returnTo.current?.isConnected) returnTo.current = canvas;
    const wasInert = surface.hasAttribute("inert");
    surface.toggleAttribute("inert", true);
    const header = node.querySelector<HTMLButtonElement>("header button");
    header?.focus({ preventScroll: true });
    const restoreFocus = (event: KeyboardEvent) => {
      if (event.target !== document.body || event.isComposing || event.defaultPrevented) return;
      if (event.key === "Escape") close();
      else if (event.key === "Tab") header?.focus({ preventScroll: true });
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", restoreFocus);
    return () => {
      window.removeEventListener("keydown", restoreFocus);
      surface.toggleAttribute("inert", wasInert);
      const target = returnTo.current;
      returnTo.current = null;
      if (target?.isConnected) target.focus({ preventScroll: true });
      else if (canvas.isConnected) canvas.focus({ preventScroll: true });
    };
  }, [open, close, canvasRef]);

  function act(perform: () => string | void) {
    setConfirmReset(false);
    try {
      setNotice(perform() || "");
      setSnapshot(game.inspect());
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Lab action failed.");
    }
  }

  function launch(create: () => Scenario) {
    act(() => {
      const start = create();
      const { state: next, events, steps } = structuredClone(start);
      if (steps) game.replay(steps);
      else game.load(next, next.report ? events : undefined);
      setSeed(next.seed);
      setInitial(start);
      if (next.report && next.battle) {
        const { battle, report } = next;
        const value = payload(battle);
        if (battle.hosts.length) return report.status + " / " + battle.hosts.map(h => h.id + " " + h.payload).join(" / ");
        if (events.some(event => event.kind === "overflow")) {
          return report.status + " / " + events.filter(event => event.kind === "scale").length + " steps / " + value;
        }
        return report.status + " / " + value + " of " + battle.threshold;
      }
      return (next.battle?.protocol ?? next.phase.toUpperCase()) + " loaded.";
    });
  }

  function edit(change: Parameters<Edit>[0]) {
    act(() => {
      const latest = game.inspect().state;
      if (!latest || !state || encode(latest) !== encode(state)) {
        setSnapshot(game.inspect());
        throw new Error("Run changed. Check the current values and try again.");
      }
      const draft = structuredClone(latest);
      const message = change(draft);
      game.load(draft);
      return message;
    });
  }

  return (
    <aside ref={panel} className={styles.lab} role={open ? "dialog" : undefined} aria-modal={open || undefined}
      aria-label="NULL lab" data-null-lab="" data-open={open} data-lenis-prevent=""
      onFocus={event => {
        const previous = event.relatedTarget;
        if (previous instanceof HTMLElement && !event.currentTarget.contains(previous)) {
          returnTo.current = previous;
          if (snapshot) setSnapshot(game.inspect());
        }
      }}
      onKeyDown={event => {
        if (event.key === "Tab" && snapshot) {
          const items = event.currentTarget.querySelectorAll<HTMLElement>("button:enabled,input:enabled,select:enabled,[tabindex='0']");
          const first = items[0], last = items[items.length - 1];
          if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        }
        if (event.key === "Escape" && snapshot && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}>
      <header>
        {snapshot && <span>NULL_ / {snapshot.screen.toUpperCase()} {state && "· " + state.seed}</span>}
        <button type="button" className={styles.toggle} aria-expanded={!!snapshot}
          onClick={() => snapshot ? close() : setSnapshot(game.inspect())}>
          {snapshot ? "[CLOSE]" : "[LAB]"}
        </button>
      </header>
      {snapshot && <>
        <div className={styles.sections} role="group" aria-label="Lab tools">
          {sections.map(name => <button key={name} type="button" aria-pressed={section === name}
            onClick={() => {
              setSnapshot(game.inspect());
              setSection(name);
              setNotice("");
              setConfirmReset(false);
            }}>{name}</button>)}
        </div>
        <div className={styles.body} key={section}>
          {section === "Run" && <>
            <div className={styles.group}>
              <div className={styles.row}>
                <label>Seed<input value={seed} maxLength={24} spellCheck={false} autoComplete="off"
                  onChange={event => setSeed(event.target.value)} /></label>
                <button type="button" onClick={() => setSeed(crypto.getRandomValues(new Uint32Array(1))[0].toString(16).toUpperCase())}>Roll seed</button>
              </div>
              <div className={styles.row}>
                <Picker label="Run mode" value={mode} options={["signal", "deep"]} onChange={setMode} />
                <Picker label="Starting strain" value={strain} options={strainNames} onChange={setStrain} />
              </div>
              <button type="button" className={styles.primary} onClick={() => launch(() => newRun(seed, mode, { strain }))}>New run</button>
            </div>
            <div className={styles.group}>
              <Picker label="Scenario preset" value={scenario} options={presets} onChange={setScenario} />
              <button type="button" onClick={() => launch(() => preset(scenario, seed, mode, strain))}>Load preset</button>
              <div className={styles.row}>
                {(["MAP", "MARKET", "COMPILER"] as const).map(name =>
                  <button key={name} type="button" onClick={() => launch(() => preset(name, seed, mode, strain))}>{name}</button>)}
              </div>
            </div>
            <div className={styles.group}>
              <Picker label="Opponent" value={opponent} options={protocolNames} onChange={setOpponent} />
              <p>{encounterSpec(opponent, false, true).rule}</p>
              {opponent === "ROOT" ? <p>ROOT uses all six resonant processes.</p> :
                <Picker label="Build" value={activeBuild} options={["Standard", ...buildNames]} onChange={setBuild} />}
              {activeBuild !== "Standard" && opponent !== "ROOT" &&
                <p>{builds[activeBuild].hand.slice(0, opponent === "KERNEL" ? 3 : 5).join(" / ")}</p>}
              {activeBuild === "Distributed network" && !protocols[opponent].migration &&
                <p>Choose WATCHDOG, QUARANTINE or NETWORK SPLIT to use host links.</p>}
              <button type="button" onClick={() => launch(() => fight(seed, opponent, activeBuild))}>Start fight</button>
            </div>
            <div className={styles.group}>
              {confirmReset ? <>
                <p>Erase the isolated lab save?</p>
                <div className={styles.row}>
                  <button type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
                  <button type="button" onClick={() => act(() => {
                    game.reset();
                    setInitial(undefined);
                    return "Lab save reset.";
                  })}>Confirm reset</button>
                </div>
              </> : <div className={styles.row}>
                {initial && <button type="button" onClick={() => launch(() => initial)}>Restart last</button>}
                <button type="button" onClick={() => setConfirmReset(true)}>Reset lab save</button>
              </div>}
            </div>
          </>}
          {section === "Edit" && (state ? <Editor state={state} edit={edit} /> : <p>Start a run or load a preset to edit it.</p>)}
          {section === "Tests" && <>
            <div className={styles.group}>
              <p>Load a result and play its events. Each test replaces the lab run.</p>
              <div className={styles.row}>
                <button type="button" onClick={() => launch(() => preset("VICTORY", seed))}>Victory</button>
                <button type="button" onClick={() => launch(() => preset("DEFEAT", seed))}>Defeat</button>
              </div>
              <button type="button" onClick={() => launch(() => testResult(seed, "MIGRATION"))}>Migration / Broadcast</button>
              <button type="button" onClick={() => launch(() => testResult(seed, "OVERLOAD"))}>Kernel / Overload</button>
              <button type="button" className={styles.primary} onClick={() => launch(() => testResult(seed, "EXTREME OVERFLOW"))}>Extreme overflow / 36-step combo</button>
            </div>
            <div className={styles.group}>
              <p>Use Inspect to pause, skip or replay the event queue.</p>
              <button type="button" onClick={() => act(() => game.skip())}>Skip animation</button>
            </div>
          </>}
          {section === "A/V" && <Output game={game} settings={snapshot.settings} act={act} />}
          {section === "Inspect" && <Inspector game={game} snapshot={snapshot} update={setSnapshot} act={act} />}
        </div>
        <div role="status" className={styles.status}>{notice || "Lab save only"}</div>
      </>}
    </aside>
  );
}
