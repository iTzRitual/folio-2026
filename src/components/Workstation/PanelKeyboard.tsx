import { useFrame } from "@react-three/fiber";
import { useId, useMemo, useRef, type FocusEvent, type RefObject } from "react";
import { Mesh, Vector3 } from "three";
import { MONITOR_CONTROLS } from "@/lib/monitorControls";
import {
  buttonActive, knobNormalized, resetMonitorKnob, setMonitorKnob, toggleMonitorButton,
  type MonitorButton, type MonitorState,
} from "@/lib/monitorState";
import styles from "./monitorKeyboard.module.css";

const buttons = MONITOR_CONTROLS.filter(control => control.kind === "button");
const knobs = MONITOR_CONTROLS.filter(control => control.kind === "knob").sort((a, b) => a.x - b.x || b.y - a.y);
const controls = [...buttons.filter(button => button.id !== "power"), ...knobs, ...buttons.filter(button => button.id === "power")];
const labels: Record<MonitorButton, string> = {
  power: "Power", inputMode: "Input", inputSelect: "Source", blueOnly: "Blue only",
  underScan: "Underscan", hvDelay: "H/V delay", syncExternal: "External sync",
};

type Props = {
  monitor: MonitorState;
  current: MonitorState;
  onSignal: () => void;
  source: RefObject<HTMLButtonElement | null>;
  active: RefObject<HTMLDivElement | null>;
};

export function usePanelFocus() {
  const active = useRef<HTMLDivElement | null>(null);
  const target = useRef<Mesh | null>(null);
  const { center, edge } = useMemo(() => ({ center: new Vector3(), edge: new Vector3() }), []);

  useFrame(({ scene, camera, size }) => {
    const node = active.current;
    if (!node?.isConnected) return;
    const name = "MonitorControl_" + node.dataset.part;
    if (target.current?.parent?.name !== name) {
      const mesh = scene.getObjectByName(name)?.children[0];
      if (!(mesh instanceof Mesh)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      target.current = mesh;
    }
    const mesh = target.current;
    const bounds = mesh.geometry.boundingBox;
    if (!bounds) return;
    mesh.updateWorldMatrix(true, false);
    bounds.getCenter(center);
    center.setZ(bounds.max.z);
    edge.copy(center).setX(bounds.max.x);
    center.applyMatrix4(mesh.matrixWorld).project(camera);
    edge.applyMatrix4(mesh.matrixWorld).project(camera);
    const w = Math.hypot((edge.x - center.x) * size.width, (edge.y - center.y) * size.height);
    const h = w * (bounds.max.y - bounds.min.y) / (bounds.max.x - bounds.min.x);
    const x = Math.round((center.x + 1) * size.width / 2);
    const y = Math.round((1 - center.y) * size.height / 2);
    if (node.style.getPropertyValue("--x") !== x + "px") node.style.setProperty("--x", x + "px");
    if (node.style.top !== y + "px") node.style.top = y + "px";
    if (node.style.width !== Math.round(w) + "px") node.style.width = Math.round(w) + "px";
    if (node.style.height !== Math.round(h) + "px") node.style.height = Math.round(h) + "px";
  }, .69);
  return active;
}

export function PanelKeyboard({ monitor, current, onSignal, source, active }: Props) {
  const instructions = useId();
  return <div role="group" aria-label="CRT controls" data-lenis-prevent="">
    <span id={instructions} hidden>Use the arrow keys to adjust. Press 0 or Enter to reset.</span>
    {controls.map(control => {
      const part = {
        className: styles.part, "data-part": control.id,
        onFocus: (event: FocusEvent<HTMLDivElement>) => { active.current = event.currentTarget; },
        onBlur: () => { active.current = null; },
      };
      if (control.kind === "button") {
        const id = control.id;
        const state = id === "power" ? current.power : buttonActive(current, id);
        const mode = current.inputMode;
        const value = id === "inputMode" ? mode : id === "inputSelect" ? (mode === "LINE" ? current.lineInput : current.rgbMode) : null;
        return <div key={id} {...part} data-caption={labels[id] + " · " + (value ?? (state ? "On" : "Off"))}>
          <button type="button" ref={id === "inputSelect" ? source : undefined}
            disabled={!current.power && id !== "power"} aria-pressed={value ? undefined : state}
            onClick={() => { toggleMonitorButton(monitor, id); onSignal(); }}>
            {labels[id]}{value && " · " + value}
          </button>
        </div>;
      }
      const id = control.id;
      const amount = Math.round(knobNormalized(current, id) * 100);
      const label = id.replace(/([RGB])$/, " $1");
      return <div key={id} {...part} data-knob="" data-caption={label + " " + amount + " · 0 Reset"}>
        <input type="range" min={-100} max={100} value={amount} aria-label={label} disabled={!current.power}
          aria-keyshortcuts="0 Enter" aria-describedby={instructions}
          onChange={event => setMonitorKnob(monitor, id, event.currentTarget.valueAsNumber / 100)}
          onKeyDown={event => {
            if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== "0" && event.key !== "Enter")) return;
            event.preventDefault();
            resetMonitorKnob(monitor, id);
          }} />
      </div>;
    })}
  </div>;
}
