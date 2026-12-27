import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Euler, MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { AXIS } from "@/config/studyAxis";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { heroModelPlacement } from "@/lib/heroModelPlacement";
import { orbitMomentumStep, orbitReleaseVelocity, type OrbitDragSample } from "@/lib/projectOrbitMotion";

const { grip } = AXIS;
const { clamp, damp, smoothstep } = MathUtils;

export function useTurn(reduced: boolean, started: boolean) {
  const layout = useHeroLayout();
  const { progressRef, revealProgressRef, loopProgressRef } = useHeroTransition();
  const state = useMemo(() => ({
    time: 0,
    rotation: new Euler(0, 0, 0, "YXZ"),
    enabled: false,
    held: false,
    pressure: 0,
    yaw: 0,
    pitch: 0,
    speed: 0,
    released: 0,
    cancel: () => {},
  }), []);

  useEffect(() => {
    const { width, height } = layout.size;
    const radius = Math.min(width, height);
    const leverage = radius * grip.leverage;
    const samples: OrbitDragSample[] = [];
    let drag: { id: number; target: Element; x: number; y: number } | null = null;
    let previous: string | null = null;
    const cursor = (value: string) => {
      if (value) previous ??= document.body.style.cursor;
      if (previous !== null) document.body.style.cursor = value || previous;
      if (!value) previous = null;
    };
    const hit = (event: PointerEvent) => {
      if (!state.enabled || event.pointerType === "touch" || !(event.target instanceof Element)) return false;
      if (event.target.closest("a,button,input,textarea,select,[contenteditable]")) return false;
      const center = .5 - AXIS.elevation - heroModelPlacement(layout, progressRef.current, 1).y;
      return Math.hypot((event.clientX - width / 2) / grip.radiusX, (event.clientY - center * height) / grip.radiusY) < radius;
    };
    const end = (throwing: boolean) => {
      const current = drag;
      drag = null;
      state.held = false;
      state.speed = throwing && !reduced ? orbitReleaseVelocity(samples, performance.now()) : 0;
      state.released = 0;
      if (current?.target.hasPointerCapture(current.id)) current.target.releasePointerCapture(current.id);
      cursor("");
    };
    const cancel = () => end(false);
    state.cancel = cancel;
    const down = (event: PointerEvent) => {
      if (drag || !event.isPrimary || event.button !== 0 || !hit(event) || !(event.target instanceof Element)) return;
      drag = { id: event.pointerId, target: event.target, x: event.clientX, y: event.clientY };
      state.held = true;
      state.speed = 0;
      samples.length = 0;
      samples.push({ time: performance.now(), phase: state.yaw });
      event.target.setPointerCapture(event.pointerId);
      event.preventDefault();
      cursor("grabbing");
    };
    const move = (event: PointerEvent) => {
      if (!drag) {
        cursor(hit(event) ? "grab" : "");
        return;
      }
      if (event.pointerId !== drag.id) return;
      state.yaw += (event.clientX - drag.x) / leverage;
      state.pitch = clamp(state.pitch + (event.clientY - drag.y) / leverage, -grip.pitch, grip.pitch);
      drag.x = event.clientX;
      drag.y = event.clientY;
      const time = performance.now();
      samples.push({ time, phase: state.yaw });
      while (samples.length > 2 && samples[1].time < time - CONFIG.projectOrbit.DRAG.VELOCITY_WINDOW_MS) samples.shift();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId === drag?.id) end(event.type === "pointerup");
    };
    const leave = () => { if (!drag) cursor(""); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("lostpointercapture", up, true);
    window.addEventListener("blur", cancel);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancel();
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("lostpointercapture", up, true);
      window.removeEventListener("blur", cancel);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [layout, progressRef, reduced, state]);

  useFrame((_, delta) => {
    const p = progressRef.current;
    state.time = started ? state.time + delta : 0;
    const opening = 1 - smoothstep(state.time, 1, 1 + CONFIG.model.FRAGMENTS.ENTRANCE_DURATION);
    const profile = reduced ? 0 : AXIS.profile * opening * (1 - smoothstep(p, 0, AXIS.exit.clear[1]));
    const enabled = started && !profile && p <= CONFIG.model.INTERACTION_LOCK_EPSILON && revealProgressRef.current === 0
      && loopProgressRef.current === 0 && caseStudyStage.dim === 0;
    if (!enabled && state.enabled) {
      state.cancel();
      state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
    }
    state.enabled = enabled;
    const dt = Math.min(delta, CONFIG.projectOrbit.IDLE_MAX_FRAME_DELTA);
    if (!state.held && !reduced && (state.speed || state.pitch || state.yaw)) {
      state.released += dt;
      const step = orbitMomentumStep(state.speed, dt, grip.friction, 0);
      state.yaw += step.angle;
      state.speed = step.velocity;
      if (state.released > grip.delay) {
        const angle = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
        state.yaw = damp(angle, 0, grip.settle, dt);
        state.pitch = damp(state.pitch, 0, grip.settle, dt);
        if (Math.abs(state.speed) + Math.abs(state.yaw) + Math.abs(state.pitch) < .001) state.yaw = state.pitch = state.speed = 0;
      }
    }
    const weight = 1 - smoothstep(p, CONFIG.model.INTERACTION_LOCK_EPSILON, CONFIG.heroAssembly.BACKGROUND_END);
    if (!weight) state.yaw = state.pitch = state.speed = 0;
    state.rotation.set(state.pitch * weight, state.yaw * weight + profile, 0);
    const goal = state.held ? 1 : 0;
    state.pressure = reduced ? 0 : Math.abs(goal - state.pressure) < .001 ? goal : damp(state.pressure, goal, grip.response, dt);
  }, -4);

  return state;
}
