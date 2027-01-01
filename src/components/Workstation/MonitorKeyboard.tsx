import { games } from "@/lib/desktopGames";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { windowControls, type DesktopFocus, type WindowControl } from "@/lib/desktopFocus";
import { MONITOR_DEFAULTS, type MonitorState } from "@/lib/monitorState";
import { rootScrollLock } from "@/lib/rootScrollLock";
import type { SourceManifest } from "@/lib/sourceManifest";
import { revealSourceFile, scrollSourceFile, type VSCodeRenderer } from "@/lib/vscodeRenderer";
import { isWindowApp, windowDockId, type WindowAppId, type WorkstationDesktop } from "@/lib/workstationDesktop";
import type { DetailsSectionKey } from "@/data/detailsContent";
import { appNames, isCanvasApp } from "@/lib/crtApps/state";
import { AppControls } from "./AppControls";
import type { PortfolioCapture } from "./PortfolioCapture";
import { PanelKeyboard, usePanelFocus } from "./PanelKeyboard";
import { DesktopMenu } from "./DesktopMenu";
import { useGamingController } from "./Gaming";
import styles from "./monitorKeyboard.module.css";

const origin = (): [number, number] => [0, 0];
const fields = Object.keys(MONITOR_DEFAULTS) as (keyof MonitorState)[];

type Props = {
  framing: RefObject<{ active: boolean; focused: boolean }>;
  portrait: boolean;
  panelHost: RefObject<HTMLDivElement | null>;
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
  openSection: (section: DetailsSectionKey, keyboard: boolean) => void;
};

type View = {
  focused: boolean;
  host: HTMLDivElement;
  panelHost: HTMLDivElement | null;
  textures: NonNullable<PortfolioCapture["desktop"]>;
  monitor: MonitorState;
  results: boolean;
  app: WindowAppId | null;
  version: number;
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

function showingClips(monitor: MonitorState) {
  return monitor.inputMode === "LINE" && monitor.lineInput === "B";
}

function DesktopKeyboard({ view, desktop, framing, monitor: signal, focusRef, commands, capture, openSection, controlsScale, runAction, playClips, minimize, close, portrait, source }: Props & {
  view: View;
  source: RefObject<HTMLButtonElement | null>;
}) {
  const { app, textures, monitor } = view;
  const clips = showingClips(monitor);
  const screen = useRef<HTMLDivElement>(null);
  const windowButtons = useRef<HTMLDivElement>(null);
  const pending = useRef<{ id: string; from: Element | null } | null>(null);
  const phone = textures.apps.phone;
  const covered = clips || !monitor.power || (portrait && app === "vscode") || (phone && isCanvasApp(app));
  const available = (id: string) => Boolean(commands[id]);

  useLayoutEffect(() => () => { focusRef.current = null; }, [focusRef]);

  const focusWindow = (id: string) => {
    if (id !== app || desktop.openApp !== app) return false;
    const button = windowButtons.current?.querySelector("button");
    button?.focus({ preventScroll: true });
    return document.activeElement === button;
  };
  const open = (id: string) => {
    if (!available(id)) return;
    if (isWindowApp(id)) {
      const target = id === "safari" ? "reader" : id;
      if (desktop.openApp !== target) commands[id]?.(0);
      pending.current = focusWindow(target) ? null : { id: target, from: document.activeElement };
      return;
    }
    if (id === "clips") {
      source.current?.focus({ preventScroll: true });
      pending.current = { id: "dock:clips", from: document.activeElement };
    }
    commands[id]?.(0);
  };
  const returnToDock = (id: string) => {
    const target = screen.current?.querySelector<HTMLButtonElement>(`[data-dock-app="${id}"]`);
    target?.focus({ preventScroll: true });
    if (document.activeElement !== target) pending.current = { id: "dock:" + id, from: document.activeElement };
  };
  const release = (action: (app: WindowAppId) => void) => {
    if (!app) return;
    returnToDock(windowDockId(app));
    action(app);
  };

  useLayoutEffect(() => {
    const requested = pending.current;
    if (!requested) return;
    if (document.activeElement !== document.body && document.activeElement !== requested.from) {
      pending.current = null;
      return;
    }
    if (requested.id.startsWith("dock:") && !covered && !showingClips(signal)) {
      pending.current = null;
      returnToDock(requested.id.slice(5));
    } else if (focusWindow(requested.id)) pending.current = null;
  });

  useLayoutEffect(() => {
    if (!view.focused) return;
    const cancel = (event: PointerEvent) => {
      if (event.type === "pointermove" && !event.movementX && !event.movementY) return;
      const active = document.activeElement;
      if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) && screen.current?.contains(active)) return;
      if (active instanceof HTMLElement && screen.current?.contains(active)) active.blur();
      pending.current = null;
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (!portrait || event.key !== "Escape" || rootScrollLock.active || event.defaultPrevented ||
          !framing.current.focused || !showingClips(signal)) return;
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
  }, [framing, signal, portrait, playClips, view.focused]);

  const mark = (control: WindowControl) => {
    if (app === "safari") {
      const { x, y, radius, pitch } = windowControls(textures.layout, controlsScale);
      focusRef.current = { kind: "safari", control, x: x + (control === "close" ? 0 : pitch), y, radius };
    } else if (isCanvasApp(app)) focusRef.current = { kind: "app", id: control };
    else focusRef.current = { kind: "vscode", control };
  };

  return <div ref={screen} role="group" aria-label="CRT desktop" data-crt-desktop="" data-lenis-prevent=""
    className={styles.desktop} onBlur={() => { focusRef.current = null; }}>
    <div role="group" aria-label="Dock" hidden={covered} onKeyDown={moveDock}>
      {textures.dock.layout.apps.map(({ id, label }, index) => {
        const disabled = !available(id);
        return <button type="button" key={id} data-dock-app={id} aria-label={label} aria-disabled={disabled || undefined}
          onFocus={() => { focusRef.current = { kind: "dock", index, disabled }; }}
          onClick={() => open(id)}>{label}</button>;
      })}
    </div>
    {!clips && monitor.power && app && <div ref={windowButtons} role="group" aria-label={appNames[app] + " window"} data-crt-window={app}>
      {(!portrait || (!phone && isCanvasApp(app))) && <button type="button" onFocus={() => mark("close")} onClick={() => release(close)}>Close window</button>}
      <button type="button" onFocus={() => mark("minimize")} onClick={() => release(minimize)}>Minimize</button>
      {app === "vscode" && <CodeReader view={view} focusRef={focusRef} />}
      {isCanvasApp(app) && <AppControls phone={phone} launch={open} key={app} app={app} session={capture.apps} focusRef={focusRef} openSection={openSection} />}
    </div>}
    {!covered && !app && <div role="group" aria-label="Desktop games" onKeyDown={moveDock}>
      {games.map(({ id, label }) => <button key={id} type="button" data-desktop-game={id}
        onFocus={() => { focusRef.current = { kind: "game", id }; }}
        onClick={() => open(id)}>{label}</button>)}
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
  const { framing, portrait, panelHost, monitor, desktop, capture, sources, onSignal, host, focusRef } = props;
  const source = useRef<HTMLButtonElement>(null);
  const activePart = usePanelFocus();
  const gaming = useGamingController();
  const [view, setView] = useState<View | null>(null);
  const last = useRef<View | null>(null);
  useFrame(() => {
    if (gaming.session) return;
    const lens = framing.current;
    const previous = last.current;
    const textures = capture.desktop;
    if (!lens.active || !textures || !host.current || rootScrollLock.active) {
      if (previous) {
        focusRef.current = null;
        last.current = null;
        setView(null);
      }
      return;
    }
    const app = desktop.openApp;
    const editor = app === "vscode" ? textures.vscode : undefined;
    if (previous && previous.focused === lens.focused && previous.host === host.current && previous.panelHost === panelHost.current &&
        previous.textures === textures && previous.results === gaming.resultsEnabled &&
        previous.app === app && previous.version === capture.apps.version && previous.path === editor?.selectedPath &&
        previous.sources === sources.current && fields.every(key => previous.monitor[key] === monitor[key])) return;
    last.current = {
      version: capture.apps.version, focused: lens.focused, host: host.current, panelHost: panelHost.current, textures, monitor: { ...monitor }, app, editor, path: editor?.selectedPath,
      sources: sources.current, results: gaming.resultsEnabled,
    };
    setView(last.current);
  }, .68);
  if (!view) return null;
  const controls = <PanelKeyboard monitor={monitor} current={view.monitor} onSignal={onSignal} source={source} active={activePart} />;
  return <Html calculatePosition={origin} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
    {createPortal(<>
      <DesktopKeyboard {...props} view={view} source={source} />
      {portrait && controls}
    </>, view.host)}
    {!portrait && view.panelHost && createPortal(controls, view.panelHost)}
  </Html>;
}
