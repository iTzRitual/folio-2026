import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { windowControls, type DesktopFocus, type WindowControl } from "@/lib/desktopFocus";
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
import { DesktopMenu } from "./DesktopMenu";
import { useGamingController } from "./Gaming";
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
  host: RefObject<HTMLDivElement | null>;
  focusRef: RefObject<DesktopFocus | null>;
  commands: Partial<Record<string, (delta: number) => void>>;
  controlsScale: number;
  runAction: (action: string) => void;
  playClips: (selected: boolean) => void;
  minimize: (app: WindowAppId) => void;
  close: (app: WindowAppId) => void;
  onSignal: () => void;
};

type View = {
  host: HTMLDivElement;
  textures: NonNullable<PortfolioCapture["desktop"]>;
  monitor: MonitorState;
  results: boolean;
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

function CodeReader({ view, focusRef }: { view: View; focusRef: Props["focusRef"] }) {
  const { editor, sources, path } = view;
  const source = useRef<HTMLDivElement>(null);
  if (!editor || !sources) return <span role="status">{editor?.loadState === "error" ? "Source unavailable" : "Loading source"}</span>;
  const file = sources.files.find(item => item.path === path);
  return <>
    <select aria-label="Source file" value={path ?? ""}
      onFocus={() => { focusRef.current = { kind: "vscode", control: "files" }; }}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          source.current?.focus({ preventScroll: true });
        } else selectBoundary(event);
      }}
      onChange={event => revealSourceFile(editor, event.target.value)}>
      {sources.files.map(item => <option key={item.path}>{item.path}</option>)}
    </select>
    {file && <div tabIndex={0} role="region" aria-label={`Source code, ${path}`} ref={source}
      onFocus={() => { focusRef.current = { kind: "vscode", control: "source" }; }}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
        if (scrollSourceFile(editor, event.key)) event.preventDefault();
      }}>
      Scroll code with arrows, Page Up or Page Down
      <pre>{file.content}</pre>
    </div>}
  </>;
}

function moveDock(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const buttons = event.currentTarget.querySelectorAll("button");
  const current = Array.from(buttons).findIndex(node => node === event.target);
  if (current === -1) return;
  let index: number;
  switch (event.key) {
    case "ArrowLeft": index = Math.max(0, current - 1); break;
    case "ArrowRight": index = Math.min(buttons.length - 1, current + 1); break;
    case "Home": index = 0; break;
    case "End": index = buttons.length - 1; break;
    default: return;
  }
  event.preventDefault();
  buttons[index].focus({ preventScroll: true });
}

function DesktopKeyboard({ view, focusRef, commands, controlsScale, runAction, playClips, minimize, close, portrait }: Props & { view: View }) {
  const { app, textures, monitor } = view;
  const clips = monitor.inputMode === "LINE" && monitor.lineInput === "B";
  const screen = useRef<HTMLDivElement>(null);
  const windowButtons = useRef<HTMLDivElement>(null);
  const pending = useRef<{ id: string; from: Element | null } | null>(null);
  const covered = clips || !monitor.power || (portrait && app === "vscode");
  const available = (id: string) => Boolean(commands[id]);

  const open = (id: string) => {
    if (!available(id)) return;
    if (id === app) {
      windowButtons.current?.querySelector("button")?.focus({ preventScroll: true });
      return;
    }
    if (id === "safari" || id === "vscode") pending.current = { id, from: document.activeElement };
    commands[id]?.(0);
  };
  const returnToDock = (id: string) => {
    const target = screen.current?.querySelector<HTMLButtonElement>(`[data-dock-app="${id}"]`);
    target?.focus({ preventScroll: true });
    if (document.activeElement !== target) pending.current = { id: "dock:" + id, from: document.activeElement };
  };
  const release = (action: (app: WindowAppId) => void) => {
    if (!app) return;
    returnToDock(app);
    action(app);
  };

  useLayoutEffect(() => {
    const requested = pending.current;
    if (!requested) return;
    if (document.activeElement !== document.body && document.activeElement !== requested.from) {
      pending.current = null;
      return;
    }
    if (requested.id.startsWith("dock:") && !covered) {
      pending.current = null;
      returnToDock(requested.id.slice(5));
    } else if (requested.id === app) {
      pending.current = null;
      windowButtons.current?.querySelector("button")?.focus({ preventScroll: true });
    }
  });

  useEffect(() => {
    const cancel = (event: PointerEvent) => {
      if (event.type === "pointermove" && !event.movementX && !event.movementY) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && screen.current?.contains(active)) active.blur();
      pending.current = null;
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (!clips || !portrait || event.key !== "Escape" || rootScrollLock.active || event.defaultPrevented) return;
      event.preventDefault();
      playClips(false);
      returnToDock("clips");
    };
    window.addEventListener("pointerdown", cancel, true);
    window.addEventListener("pointermove", cancel, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", cancel, true);
      window.removeEventListener("pointermove", cancel, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [clips, portrait, playClips]);

  const mark = (control: WindowControl) => {
    if (app === "safari") {
      const { x, y, radius, pitch } = windowControls(textures.layout, controlsScale);
      focusRef.current = { kind: "safari", control, x: x + (control === "close" ? 0 : pitch), y, radius };
    } else focusRef.current = { kind: "vscode", control };
  };

  return <div ref={screen} role="group" aria-label="CRT desktop" data-crt-desktop="" data-lenis-prevent=""
    className={styles.desktop} onBlur={() => { focusRef.current = null; }}>
    <div role="group" aria-label="Dock" hidden={covered} onKeyDown={moveDock}>
      {textures.dock.layout.apps.map(({ id, label }, index) => {
        const disabled = !available(id);
        return <button type="button" key={id} data-dock-app={id} aria-label={label} aria-disabled={disabled || undefined}
          aria-description={id === "gaming" ? "Launch NULL_" : undefined}
          onFocus={() => { focusRef.current = { kind: "dock", index, disabled }; }}
          onClick={() => open(id)}>{label}</button>;
      })}
    </div>
    {!clips && app && <div ref={windowButtons} role="group" aria-label={app === "safari" ? "Safari window" : "Visual Studio Code window"}>
      {!portrait && <button type="button" onFocus={() => mark("close")} onClick={() => release(close)}>Close window</button>}
      <button type="button" onFocus={() => mark("minimize")} onClick={() => release(minimize)}>Minimize</button>
      {app === "vscode" && <CodeReader view={view} focusRef={focusRef} />}
    </div>}
    {!covered && <div role="group" aria-label="Menu bar">
      <DesktopMenu name="actions" toolbar={textures.toolbar} focusRef={focusRef} results={view.results}
        enabled={available} onSelect={runAction} />
      <DesktopMenu name="go" toolbar={textures.toolbar} focusRef={focusRef} results={view.results}
        enabled={available} onSelect={open} />
    </div>}
  </div>;
}

export function MonitorKeyboard(props: Props) {
  const { framing, portrait, panel, monitor, desktop, capture, sources, onSignal, host, focusRef } = props;
  const gaming = useGamingController();
  const [view, setView] = useState<View | null>(null);
  const last = useRef<View | null>(null);
  useFrame(() => {
    if (gaming.session) return;
    const lens = framing.current;
    const previous = last.current;
    const textures = capture.desktop;
    if (!lens.active || !lens.focused || !textures || !host.current || rootScrollLock.active) {
      if (previous) {
        focusRef.current = null;
        last.current = null;
        setView(null);
      }
      return;
    }
    const active = desktop.activeApp;
    const app = active && desktop.runtimes[active].state === "open" ? active : null;
    const editor = app === "vscode" ? textures.vscode : undefined;
    if (previous && previous.host === host.current && previous.textures === textures && previous.results === gaming.resultsEnabled &&
        previous.app === app && previous.path === editor?.selectedPath &&
        previous.sources === sources.current && fields.every(key => previous.monitor[key] === monitor[key])) return;
    last.current = {
      host: host.current, textures, monitor: { ...monitor }, app, editor, path: editor?.selectedPath,
      sources: sources.current, results: gaming.resultsEnabled,
    };
    setView(last.current);
  }, .68);
  if (!view) return null;
  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
    {!panel || portrait ? createPortal(<DesktopKeyboard {...props} view={view} />, view.host) :
    <div role="group" aria-label="CRT controls" className={styles.bar} data-lenis-prevent="">
      <MonitorPanel monitor={monitor} current={view.monitor} onSignal={onSignal} />
    </div>}
  </Html>;
}
