import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { RAIL, railModes, type RailMode } from "@/config/studyRail";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { arcPoint } from "./arcStep";

const M = RAIL.motion;
const L = RAIL.layout;
const mod = MathUtils.euclideanModulo;

export function railLayout(layout: DetailsLayout, width: number, mode: RailMode) {
  const { bodyFontSize: em, headingFontSize: heading, projectStage: stage } = layout;
  const { aspect, size, gap } = railModes[mode];
  const mobile = CONFIG.mobile.STUDIO.RAIL;
  const inset = stage.rail?.inset ?? 0;
  const top = stage.rail?.flow ? stage.first - stage.rail.height * .5 : inset + heading * (stage.rail ? stage.captions ? CONFIG.detailsLayout.PROJECT_CAPTION.WIDE_HEAD : mobile.head : L.head);
  const captions = mode === "finite" && !stage.rail?.flow ? stage.captions : undefined;
  const foot = em * (captions ? RAIL.coast.label : stage.rail ? mobile.foot : L.foot);
  const clearance = captions ? captions.height + (stage.rail ? 0 : em * CONFIG.detailsLayout.PROJECT_CAPTION.CLEARANCE) : em * L.bottom;
  const room = stage.panelHeight - em * L.clearance;
  const maxHeight = (mode === "finite" ? Math.min(room, layout.usableHeight) : room) - top - foot - clearance;
  const height = stage.rail?.height ?? Math.min(maxHeight, stage.block * L.maxScale, width * size / aspect);
  const step = height * (aspect + gap);
  const film = mode === "arc" || mode === "invert" ? 2 * step * arcPoint(.5 * aspect / (aspect + gap), 0) : height * aspect;
  const y = top + height + foot;
  const arrow = L.arrows * em;
  return { mode, width, em, inset, compact: !!stage.rail, top, y, heading, height, film, step, arrow, captions, bottom: y + clearance };
}

export type RailLayout = ReturnType<typeof railLayout>;

export function railUnfold(distance: number, grid: RailLayout, usableHeight: number) {
  if (grid.compact || grid.mode !== "finite") {
    return MathUtils.clamp(1 + distance / (grid.height * RAIL.coast.unfold), 0, 1);
  }
  const remaining = MathUtils.clamp(-distance / Math.max(1, usableHeight), 0, 1);
  return 1 - Math.pow(remaining, CONFIG.detailsLayout.PROJECT_UNFOLD_POWER);
}

export function railExposure(distance: number, step: number, travel: number, mode: RailMode) {
  if (!travel) return railModes[mode].glide * (MathUtils.smoothstep(distance / step, -1.6, .16) - 1);
  const phase = MathUtils.clamp(distance, 0, travel) / step;
  if (mode === "coast") {
    const [a, b, c, d] = RAIL.coast.pacing;
    const at = phase / (travel / step);
    const curve = MathUtils.smoothstep(at, a, b) + MathUtils.smoothstep(at, c, d);
    return MathUtils.lerp(phase, curve * .5 * (travel / step), RAIL.coast.slow);
  }
  const i = Math.floor(phase);
  const stop = i + MathUtils.smoothstep(phase - i, M.arrival, 1 - M.arrival);
  return mode === "finite" ? MathUtils.lerp(phase, stop, RAIL.coast.slow) : stop;
}

export function railOffset(index: number, position: number, count: number) {
  return mod(index - position + count * .5, count) - count * .5;
}

export function createTransport(count: number) {
  let drag: { x: number; at: number; from: number; last: number; velocity: number; moved: boolean } | null = null;
  let mode: "idle" | "scroll" | "drag" | "wheel" | "step" = "idle";
  let position = 0;
  let speed = 0;
  let target = 0;
  let bend = 0;
  let timer = 0;
  let wheelStart = 0;
  let aimX = 0;
  let aimY = 0;
  let focusX = 0;
  let focusY = 0;

  function aim(x: number, y: number) {
    aimX = MathUtils.clamp(x, -1, 1);
    aimY = MathUtils.clamp(y, -1, 1);
  }
  let stationary = 0;
  let previous = 0;
  let anchor: number | null = null;
  let shift = 0;
  let active = 0;

  function snap(to: number) {
    mode = "step";
    anchor = null;
    target = to;
  }

  function step(n: number) {
    drag = null;
    const base = mode === "step" ? target : Math.round(position);
    snap(base + n);
  }

  function begin(x: number, time: number) {
    drag = { x, at: time, from: position, last: x, velocity: 0, moved: false };
  }

  function pull(x: number, time: number, width: number) {
    if (!drag || width <= 0) return false;
    const distance = drag.x - x;
    if (!drag.moved && Math.abs(distance) < M.threshold) return false;
    const dt = Math.max(.005, (time - drag.at) / 1000);
    const v = (drag.last - x) / width / dt;
    drag.velocity = MathUtils.lerp(drag.velocity, v, 1 - Math.exp(-dt * M.steer));
    drag.at = time;
    drag.last = x;
    drag.moved = true;
    mode = "drag";
    target = drag.from + distance / width;
    return true;
  }

  function end(time: number, cancel = false) {
    if (!drag) return false;
    const { moved, velocity, at } = drag;
    drag = null;
    if (!moved) return false;
    const prediction = cancel ? 0 : velocity * M.throw * Math.exp(-M.steer * Math.max(0, time - at) / 1000);
    snap(Math.round(target + MathUtils.clamp(prediction, -M.maxRoll, M.maxRoll)));
    return true;
  }

  function wheel(delta: number, width: number) {
    if (drag || !delta || width <= 0) return;
    if (mode !== "wheel") {
      target = position;
      wheelStart = active;
    }
    mode = "wheel";
    target += delta / (width * M.wheelFactor);
    timer = M.lock;
  }

  function update(scroll: number, elapsed: number, reduced: boolean) {
    const dt = MathUtils.clamp(elapsed, .001, M.maxDt);
    focusX = reduced ? 0 : MathUtils.damp(focusX, aimX, RAIL.fold.follow, dt);
    focusY = reduced ? 0 : MathUtils.damp(focusY, aimY, RAIL.fold.follow, dt);
    if (mode === "idle") {
      position = scroll;
      mode = "scroll";
    }
    if (mode === "step") {
      anchor ??= scroll;
      if (Math.abs(scroll - anchor) > M.resume) {
        shift = target - anchor;
        previous = anchor;
        mode = "scroll";
      }
    }
    if (mode === "scroll") {
      stationary = Math.abs(previous - scroll) > M.stop ? 0 : stationary + dt;
      previous = scroll;
      target = stationary > M.settle ? Math.round(scroll + shift) : scroll + shift;
    }
    if (mode === "wheel") {
      timer -= dt;
      if (timer <= 0) {
        const direction = target - wheelStart;
        const skip = Math.abs(direction) > M.wheelStep && Math.abs(direction) < .5;
        snap(skip ? wheelStart + Math.sign(direction) : Math.round(target));
      }
    }
    const before = position;
    const rate = mode === "drag" ? M.drag : mode === "wheel" ? M.steer : mode === "step" ? M.spring : M.scroll;
    const pull = target - position;
    const momentum = (speed - rate * pull) * dt;
    const damping = Math.exp(-rate * dt);
    if (reduced || Math.abs(pull) < M.stop && Math.abs(speed) < M.stop * rate) {
      position = reduced ? Math.round(target) : target;
      speed = 0;
    } else {
      position = target + (momentum - pull) * damping;
      speed = (speed - rate * momentum) * damping;
    }
    const velocity = reduced ? 0 : (position - before) / dt;
    const pressure = MathUtils.smoothstep(Math.abs(velocity), M.onset, M.impulse + M.onset);
    bend = reduced ? 0 : MathUtils.damp(bend, Math.sign(velocity) * pressure, M.steer, dt);
    if (Math.abs(bend) < M.stop) bend = 0;
    active = Math.round(position);
    return mod(active, count);
  }

  function clear() {
    drag = null;
    mode = "idle";
    anchor = null;
    shift = 0;
    aimX = aimY = focusX = focusY = 0;
    active = position = target = speed = timer = bend = stationary = previous = 0;
  }

  function align(index: number, phase: number) {
    clear();
    mode = "scroll";
    active = position = target = index;
    previous = phase;
    shift = index - phase;
  }

  return {
    step, begin, pull, end, wheel, update, clear, aim, align,
    get focusX() { return focusX; },
    get focusY() { return focusY; },
    get position() { return position; },
    get speed() { return speed; },
    get bend() { return bend; },
    get active() { return mod(active, count); },
    get dragging() { return !!drag?.moved; },
  };
}

export type Transport = ReturnType<typeof createTransport>;
