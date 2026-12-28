"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Box3, Mesh, Vector2, Vector3, type Intersection, type Object3D } from "three";
import { portraitDesk } from "@/lib/mobileComposition";
import { CONFIG } from "@/config/constants";
import { createMonitorControls } from "@/lib/monitorControls";
import { knobNormalized, resetMonitorKnob, setMonitorKnob, toggleMonitorButton, type MonitorButton, type MonitorKnob, type MonitorState } from "@/lib/monitorState";
import { acquireRootScrollLock, type RootScrollLockLease } from "@/lib/rootScrollLock";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { getCRTReferenceFrame } from "@/lib/crtScreen";
import { hintSurface } from "./Workstation/SceneAction";

const buttonActions: Record<MonitorButton, string> = {
  power: "Toggle power",
  inputMode: "Switch input mode",
  inputSelect: "Switch input",
  syncExternal: "Toggle external sync",
  blueOnly: "Toggle blue only",
  underScan: "Toggle underscan",
  hvDelay: "Toggle H/V delay",
};

export function CRTMonitor({ width, monitorState, onButtonPress, locked }: {
  locked: () => boolean;
  width: number;
  monitorState: MonitorState;
  onButtonPress?: (button: MonitorButton) => void;
}) {
  const { scene } = useGLTF(CONFIG.workstation.CRT_MODEL_URL);
  const getThree = useThree(state => state.get);
  const canvas = useThree(state => state.gl.domElement);
  const reducedMotion = usePrefersReducedMotion();
  const resources = useMemo(() => {
    const model = scene.clone(true);
    const frame = getCRTReferenceFrame(model);
    model.traverse(object => {
      if (object instanceof Mesh) object.material = Array.isArray(object.material) ? object.material.map(m => m.clone()) : object.material.clone();
      if (object.name === "CRT_Screen" || object.name === "CRT_Glass") {
        object.visible = false;
        if (object instanceof Mesh) object.raycast = () => null;
      }
    });
    return { model, ...frame };
  }, [scene]);
  const { model, screenCenter, screenWidth, screenFront } = resources;
  useEffect(() => () => {
    model.traverse(object => {
      if (object instanceof Mesh) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => m.dispose());
    });
  }, [model]);
  const runtime = useRef<ReturnType<typeof createMonitorControls> | null>(null);
  const release = useRef<(() => void) | null>(null);

  useEffect(() => {
    const controls = createMonitorControls(model);
    runtime.current = controls;
    const pointer = new Vector2();
    const hits: Intersection[] = [];
    const controlBox = new Box3();
    const center = new Vector3();
    let hovered = false;
    let savedCursor = "";
    let hoverFrame = 0;
    let pendingHover: { x: number; y: number } | null = null;
    let lastTap: { key: MonitorKnob; time: number } | null = null;
    let drag: { id: number; touch: boolean; moved: boolean; key: MonitorKnob; x: number; y: number; value: number; target: Element; cameraControls: { enabled: boolean } | null; enabled: boolean; scrollLease: RootScrollLockLease } | null = null;
    const visible = () => {
      let object: Object3D | null = model;
      while (object) { if (!object.visible) return false; object = object.parent; }
      return true;
    };
    const pick = ({ clientX, clientY }: { clientX: number; clientY: number }, touch = false) => {
      if (locked() || !visible() || canvas.closest("[inert]")) return;
      const bounds = canvas.getBoundingClientRect();
      const portrait = portraitDesk(bounds.width, bounds.height);
      if (clientX < bounds.left || clientX > bounds.right || clientY < bounds.top || clientY > bounds.bottom) return;
      pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, -(clientY - bounds.top) / bounds.height * 2 + 1);
      model.updateWorldMatrix(true, true);
      const { camera, raycaster } = getThree();
      raycaster.setFromCamera(pointer, camera);
      hits.length = 0;
      raycaster.intersectObjects(controls.pickTargets, true, hits);
      const hit = hits[0];
      const control = hit && controls.resolve(hit.object);
      if (control) return monitorState.power || control.id === "power" ? control : undefined;
      if (!touch || !portrait) return;
      let nearest: (typeof controls.controls)[number] | undefined;
      let distance = CONFIG.mobile.DESK.CONTROL_RADIUS ** 2;
      for (const candidate of controls.controls) {
        if (!monitorState.power && candidate.id !== "power") continue;
        controlBox.setFromObject(candidate.group).getCenter(center).project(camera);
        if (center.z < -1 || center.z > 1) continue;
        const dx = (center.x - pointer.x) * bounds.width / 2;
        const dy = (center.y - pointer.y) * bounds.height / 2;
        const squared = dx * dx + dy * dy;
        if (squared < distance) {
          distance = squared;
          nearest = candidate;
        }
      }
      return nearest;
    };
    const cursor = (value: string | null) => {
      if (value) {
        if (!hovered) savedCursor = document.body.style.cursor;
        hovered = true;
        document.body.style.cursor = value;
      } else if (hovered) {
        document.body.style.cursor = savedCursor;
        hovered = false;
        hintSurface(canvas, null);
      }
    };
    const stop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    const finish = (event?: PointerEvent) => {
      if (!drag || (event && event.pointerId !== drag.id)) return;
      const previous = drag;
      drag = null;
      if (event?.type === "pointerup" && previous.touch && !previous.moved) {
        const now = performance.now();
        if (lastTap?.key === previous.key && now - lastTap.time < CONFIG.monitor.DOUBLE_TAP_MS) {
          resetMonitorKnob(monitorState, previous.key);
          lastTap = null;
        } else lastTap = { key: previous.key, time: now };
      }
      if (previous.target.hasPointerCapture(previous.id)) previous.target.releasePointerCapture(previous.id);
      if (previous.cameraControls) previous.cameraControls.enabled = previous.enabled;
      previous.scrollLease.release();
      cursor(null);
      if (event) stop(event);
    };
    const down = (event: PointerEvent) => {
      if (drag || event.button !== 0 || (event.target instanceof Element && event.target.closest("a, button, dialog"))) return;
      const control = pick(event, event.pointerType === "touch");
      if (!control) return;
      stop(event);
      if (control.kind === "button") {
        toggleMonitorButton(monitorState, control.id);
        onButtonPress?.(control.id);
        return;
      }
      const target = event.target instanceof Element ? event.target : canvas;
      const cameraControls = (getThree().controls as { enabled: boolean } | null) ?? null;
      drag = { id: event.pointerId, touch: event.pointerType !== "mouse", moved: false, key: control.id, x: event.clientX, y: event.clientY,
        value: knobNormalized(monitorState, control.id), target, cameraControls,
        enabled: cameraControls?.enabled ?? false,
        scrollLease: acquireRootScrollLock(window.scrollY) };
      target.setPointerCapture(event.pointerId);
      if (cameraControls) cameraControls.enabled = false;
      hintSurface(canvas, null);
      cursor("grabbing");
    };
    const move = (event: PointerEvent) => {
      if (drag) {
        if (event.pointerId !== drag.id) return;
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > CONFIG.monitor.TAP_SLOP) drag.moved = true;
        setMonitorKnob(monitorState, drag.key, drag.value + (event.clientX - drag.x + drag.y - event.clientY) / CONFIG.monitor.DRAG_PIXELS * 2);
        stop(event);
      } else if (event.pointerType === "mouse" && !(event.target instanceof Element && event.target.closest("a, button, dialog"))) {
        pendingHover = { x: event.clientX, y: event.clientY };
        if (hoverFrame) return;
        hoverFrame = requestAnimationFrame(() => {
          hoverFrame = 0;
          const point = pendingHover;
          pendingHover = null;
          if (drag || !point) return;
          const control = pick({ clientX: point.x, clientY: point.y });
          cursor(control ? control.kind === "knob" ? "grab" : "pointer" : null);
          if (control) {
            const action = control.kind === "button" ? buttonActions[control.id] : "Drag " + control.id.replace(/([RGB])$/, " $1");
            hintSurface(canvas, { action, ...point });
          }
        });
      } else {
        pendingHover = null;
        cursor(null);
      }
    };
    const doubleClick = (event: MouseEvent) => {
      const control = pick(event);
      if (control?.kind !== "knob") return;
      resetMonitorKnob(monitorState, control.id);
      stop(event);
    };
    const click = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a, button, dialog")) return;
      if (pick(event, "pointerType" in event && event.pointerType === "touch")) stop(event);
    };
    const blur = () => { pendingHover = null; finish(); cursor(null); };
    release.current = blur;
    const preventTouchScroll = (event: TouchEvent) => { if (drag) event.preventDefault(); };
    const wheel = (event: WheelEvent) => { if (drag) stop(event); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, { capture: true, passive: false });
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
    window.addEventListener("lostpointercapture", finish, true);
    window.addEventListener("dblclick", doubleClick, true);
    window.addEventListener("click", click, true);
    window.addEventListener("blur", blur);
    window.addEventListener("touchmove", preventTouchScroll, { capture: true, passive: false });
    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    return () => {
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      release.current = null;
      finish(); cursor(null);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      window.removeEventListener("lostpointercapture", finish, true);
      window.removeEventListener("dblclick", doubleClick, true);
      window.removeEventListener("click", click, true);
      window.removeEventListener("blur", blur);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("touchmove", preventTouchScroll, true);
      controls.dispose(); runtime.current = null;
    };
  }, [model, monitorState, onButtonPress, locked, runtime, canvas, getThree]);

  useFrame((_, delta) => {
    if (locked()) release.current?.();
    runtime.current?.syncPhysicalControlsFromState(monitorState, delta, reducedMotion);
  });
  const scale = width / screenWidth;
  return <group name="CRTMonitor" scale={scale} position={[-screenCenter.x * scale, -screenCenter.y * scale, -(screenFront + CONFIG.workstation.CRT_SCREEN_CLEARANCE) * scale]} dispose={null}>
    <primitive object={model} />
  </group>;
}
