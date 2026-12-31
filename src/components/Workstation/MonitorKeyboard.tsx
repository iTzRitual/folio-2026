import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { MONITOR_CONTROLS } from "@/lib/monitorControls";
import {
  buttonActive, knobNormalized, MONITOR_DEFAULTS, resetMonitorKnob, setMonitorKnob,
  toggleMonitorButton, type MonitorButton, type MonitorKnob, type MonitorState,
} from "@/lib/monitorState";
import { rootScrollLock } from "@/lib/rootScrollLock";
import type { SourceManifest } from "@/lib/sourceManifest";
import { revealSourceFile, scrollSourceFile, type VSCodeRenderer } from "@/lib/vscodeRenderer";
import type { WindowAppId, WorkstationDesktop } from "@/lib/workstationDesktop";
import type { PortfolioCapture } from "./PortfolioCapture";
import styles from "./monitorKeyboard.module.css";

const origin = (): [number, number] => [0, 0];
const knobs = MONITOR_CONTROLS.filter(control => control.kind === "knob");
const fields = Object.keys(MONITOR_DEFAULTS) as (keyof MonitorState)[];
const labels: Record<MonitorButton, string> = {
  power: "Power", inputMode: "Input", inputSelect: "Source", blueOnly: "Blue only",
  underScan: "Underscan", hvDelay: "H/V delay", syncExternal: "External sync",
};

type Props = {
  framing: RefObject<{ active: boolean; focused: boolean }>;
  portrait: boolean;
  panel: boolean;
  monitor: MonitorState;
  desktop: WorkstationDesktop;
  capture: PortfolioCapture;
  sources: RefObject<SourceManifest | null>;
  open: (app: WindowAppId) => void;
  playClips: (selected: boolean) => void;
  minimize: (app: WindowAppId) => void;
  close: (app: WindowAppId) => void;
  onSignal: () => void;
  onTheme: () => void;
};

type View = {
  monitor: MonitorState;
  app: WindowAppId | null;
  editor?: VSCodeRenderer;
  path?: string | null;
  sources: SourceManifest | null;
};

function selectBoundary(event: KeyboardEvent<HTMLSelectElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
  if (event.key !== "Home" && event.key !== "End") return;
  event.preventDefault();
  const menu = event.currentTarget;
  const index = event.key === "Home" ? 0 : menu.options.length - 1;
  if (menu.selectedIndex === index) return;
  menu.selectedIndex = index;
  menu.dispatchEvent(new Event("change", { bubbles: true }));
}

function MonitorPanel({ monitor, current, onSignal }: Pick<Props, "monitor" | "onSignal"> & { current: MonitorState }) {
  const [knob, setKnob] = useState<MonitorKnob>("brightness");
  const mode = current.inputMode;
  const source = mode === "LINE" ? current.lineInput : current.rgbMode;
  const amount = Math.round(knobNormalized(current, knob) * 100);
  return <>
    {MONITOR_CONTROLS.map(control => {
      if (control.kind !== "button") return null;
      const id = control.id;
      const value = id === "inputMode" ? mode : id === "inputSelect" ? source : null;
      return <button type="button" key={id} disabled={!current.power && id !== "power"}
        aria-pressed={value ? undefined : id === "power" ? current.power : buttonActive(current, id)}
        onClick={() => { toggleMonitorButton(monitor, id); onSignal(); }}>
        {labels[id]}{value && " · " + value}
      </button>;
    })}
    <select aria-label="Picture control" value={knob} disabled={!current.power} onKeyDown={selectBoundary}
      onChange={event => setKnob(event.target.value as MonitorKnob)}>
      {knobs.map(({ id }) => <option value={id} key={id}>{id[0].toUpperCase() + id.slice(1).replace(/([RGB])$/, " $1")}</option>)}
    </select>
    <input type="range" min={-100} max={100} value={amount} aria-label={knob} disabled={!current.power}
      onChange={event => setMonitorKnob(monitor, knob, event.currentTarget.valueAsNumber / 100)} />
    <output>{amount}</output>
    <button type="button" disabled={!current.power} onClick={() => resetMonitorKnob(monitor, knob)}>Reset {knob}</button>
  </>;
}

function CodeReader({ editor, sources, path }: Pick<View, "editor" | "sources" | "path">) {
  if (!editor || !sources) return <span role="status">{editor?.loadState === "error" ? "Source unavailable" : "Loading source"}</span>;
  const file = sources.files.find(item => item.path === path);
  return <>
    <select aria-label="Source file" value={path ?? ""} onKeyDown={selectBoundary} onChange={event => revealSourceFile(editor, event.target.value)}>
      {sources.files.map(item => <option key={item.path}>{item.path}</option>)}
    </select>
    {file && <div tabIndex={0} role="region" aria-label={`Source code, ${path}`} className={styles.source}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
        if (scrollSourceFile(editor, event.key)) event.preventDefault();
      }}>
      Scroll code · Arrows / PgUp / PgDn
      <pre className="sr-only">{file.content}</pre>
    </div>}
  </>;
}

export function MonitorKeyboard({ framing, portrait, panel, monitor, desktop, capture, sources, open, playClips, minimize, close, onSignal, onTheme }: Props) {
  const [view, setView] = useState<View | null>(null);
  const last = useRef<View | null>(null);
  const code = useRef<HTMLButtonElement>(null);
  const safari = useRef<HTMLButtonElement>(null);
  useFrame(() => {
    const lens = framing.current;
    const previous = last.current;
    if (!lens.active || !lens.focused || rootScrollLock.active) {
      if (previous) {
        last.current = null;
        setView(null);
      }
      return;
    }
    const active = desktop.activeApp;
    const app = active && desktop.runtimes[active].state === "open" ? active : null;
    const editor = app === "vscode" ? capture.desktop?.vscode : undefined;
    if (previous && previous.app === app && previous.editor === editor && previous.path === editor?.selectedPath &&
        previous.sources === sources.current && fields.every(key => previous.monitor[key] === monitor[key])) return;
    last.current = { monitor: { ...monitor }, app, editor, path: editor?.selectedPath, sources: sources.current };
    setView(last.current);
  }, .68);
  const app = view?.app;
  const clips = view?.monitor.inputMode === "LINE" && view.monitor.lineInput === "B";
  const controls = panel && !portrait;
  const release = (action: (app: WindowAppId) => void) => {
    if (!app) return;
    (app === "vscode" ? code : safari).current?.focus({ preventScroll: true });
    action(app);
  };

  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
    <div role="group" aria-label={controls ? "CRT controls" : "Desktop actions"} hidden={!view}
      className={styles.bar} data-lenis-prevent="">
      {view && (controls ? <MonitorPanel monitor={monitor} current={view.monitor} onSignal={onSignal} /> : <>
        {!portrait && <button ref={safari} type="button" aria-pressed={app === "safari"} disabled={clips}
          onClick={() => open("safari")}>Safari</button>}
        <button ref={code} type="button" aria-pressed={app === "vscode"} disabled={clips}
          onClick={() => open("vscode")}>Visual Studio Code</button>
        <button type="button" aria-pressed={clips} onClick={() => playClips(!clips)}>
          {clips ? "Show desktop" : "PlayStation clips"}
        </button>
        <button type="button" onClick={onTheme}>Toggle theme</button>
        {!clips && app && <>
          <button type="button" onClick={() => release(minimize)}>Minimize</button>
          <button type="button" onClick={() => release(close)}>Close window</button>
          {app === "vscode" && <CodeReader editor={view.editor} sources={view.sources} path={view.path} />}
        </>}
      </>)}
    </div>
  </Html>;
}
