import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { RAIL } from "@/config/studyRail";
import { railOffset, type Transport } from "./transport";

const M = RAIL.motion;
const C = RAIL.coast;
const { clamp, damp, smoothstep, euclideanModulo: mod } = MathUtils;

export function captionOpacity({ dragging, position, active, speed }: Transport) {
  const { HIDE_DISTANCE, HIDE_SPEED } = CONFIG.detailsLayout.PROJECT_CAPTION;
  if (dragging) return 0;
  return 1 - smoothstep(Math.max(Math.abs(position - active) / HIDE_DISTANCE, Math.abs(speed) / HIDE_SPEED), 0, 1);
}

export function createCoast(count: number, finite = false) {
  const limit = (value: number) => finite ? clamp(value, 0, count - 1) : value;
  const indexOf = (value: number) => finite ? limit(Math.round(value)) : mod(Math.round(value), count);
  const sign = finite ? -1 : 1;
  let drag: { x: number; t: number; velocity: number; last: number; from: number; moved: boolean } | null = null;
  let previous: number | null = null;
  let distance: number | null = null;
  let direction = 1;
  let target = 0;
  let position = 0;
  let speed = 0;
  let carry = 0;
  let rest = 0;
  let stationaryTime = 0;
  let anchor: number | null = null;
  let destination: number | null = null;
  let stop = 0;
  let wheelLock = 0;
  let bend = 0;
  let focusX = 0;
  let focusY = 0;
  let aimX = 0;
  let aimY = 0;
  let reading = -1;
  let dwell = -1;
  let over = -1;
  let moved = 0;
  let link = false;

  function leave() {
    dwell = over = -1;
    moved = 0;
    link = false;
  }

  function inspect(dx: number, dy: number, index: number | null, label = false) {
    if (index === null || drag) return leave();
    if (!dx && !dy) return;
    const item = indexOf(index);
    if (over !== item) leave();
    over = item;
    link = label;
    const movement = Math.hypot(dx, dy);
    moved += movement;
    if (moved >= C.sampleMove && (dwell < 0 || dwell < C.dwell && movement >= C.sampleMove)) dwell = 0;
  }

  function aim(x: number, y: number) {
    aimX = clamp(x, -1, 1);
    aimY = clamp(y, -1, 1);
  }

  function step(n: number, from?: number) {
    drag = null;
    leave();
    wheelLock = 0;
    direction = Math.sign(n) || direction;
    const base = Math.round(rest > 0 ? target : position);
    target = finite ? limit((from ?? base) + n) : base + (from === undefined ? 0 : railOffset(from, base, count)) + n;
    rest = C.lead;
    carry = 0;
    return indexOf(target);
  }

  function begin(x: number, t: number) {
    leave();
    drag = { x, t, velocity: 0, last: x, from: position, moved: false };
    wheelLock = 0;
    carry = 0;
  }

  function pull(x: number, time: number, width: number) {
    if (!drag || width <= 0) return false;
    const dx = x - drag.x;
    if (!drag.moved && Math.abs(dx) < M.threshold) return false;
    const dt = Math.max(.005, (time - drag.t) / 1000);
    drag.velocity = damp(drag.velocity, sign * (x - drag.last) / width / dt, M.steer, dt);
    drag.t = time;
    drag.last = x;
    drag.moved = true;
    direction = Math.sign(drag.velocity) || direction;
    target = limit(drag.from + sign * dx / width);
    rest = 0;
    return true;
  }

  function end(time: number, cancel = false) {
    if (!drag) return false;
    const { moved, velocity, t } = drag;
    drag = null;
    if (!moved) return false;
    const speed = cancel ? 0 : velocity * Math.exp(-M.steer * Math.max(0, time - t) / 1000);
    target = limit(Math.round(target + clamp(speed * M.throw, -M.maxRoll, M.maxRoll)));
    rest = C.lead;
    return true;
  }

  function wheel(delta: number, width: number) {
    if (drag || !delta || width <= 0) return;
    leave();
    if (wheelLock <= 0) target = position;
    target = limit(target - sign * delta / (width * M.wheelFactor));
    direction = -Math.sign(delta);
    rest = 0;
    wheelLock = M.lock;
  }

  function project(from: number, to: number) {
    if (from === to) return target;
    const edge = to > from ? count - 1 : 0;
    const fraction = Math.min(1, Math.abs((to - from) / (edge - from)));
    return limit(MathUtils.lerp(target, edge, fraction));
  }

  function settle(scroll: number, end: number, dt: number, manual: boolean) {
    if (manual) {
      stationaryTime = 0;
      destination = anchor = null;
      return target;
    }
    const moving = destination === null || Math.abs(end - destination) > 1e-6 || Math.abs(end - scroll) > C.snapReach;
    destination = end;
    stationaryTime = moving ? 0 : stationaryTime + dt;
    if (stationaryTime >= M.settle) {
      anchor = target;
      stop = Math.round(project(scroll, end) + 1e-6);
      return stop;
    }
    if (anchor === null) return target;
    const travel = target - anchor;
    if (!travel) return stop;
    const next = stop + Math.sign(travel);
    if (Math.abs(travel) >= Math.abs(next - anchor)) {
      anchor = null;
      return target;
    }
    return limit(stop + travel / Math.abs(next - anchor));
  }

  function update(scroll: number, elapsed: number, reduced: boolean, y = scroll, pause = false, end = scroll) {
    const dt = clamp(elapsed, .001, M.maxDt);
    if (previous === null) target = position = limit(scroll);
    const last = previous ?? scroll;
    const delta = scroll - last;
    const dy = y - (distance ?? y);
    const manual = !!drag?.moved || wheelLock > 0;
    previous = scroll;
    distance = y;
    focusX = reduced ? 0 : damp(focusX, aimX, RAIL.fold.follow, dt);
    focusY = reduced ? 0 : damp(focusY, aimY, RAIL.fold.follow, dt);
    if (!manual && Math.abs(dy) > .035) {
      direction = Math.sign(dy);
      rest = 0;
      leave();
    }
    if (wheelLock > 0) {
      wheelLock -= dt;
      if (wheelLock <= 0) {
        target = Math.round(target);
        rest = C.lead;
      }
    }
    const stationary = !!drag || reduced || pause || reading >= 0;
    const following = finite && !manual && reading >= 0 && Math.abs(end - reading) <= C.snapReach;
    if (dwell >= 0) dwell += dt;
    if (finite && !manual) {
      if (following) {
        target = reading;
      } else if (delta) {
        target = project(last, scroll);
      } else if (dy < 0 && scroll === 0 || dy > 0 && scroll === count - 1) {
        target = scroll;
      }
      rest = Math.max(0, rest - dt);
    } else if (!manual) {
      const correction = Math.sin((target - last) * Math.PI * 2) * C.lock;
      target += delta - Math.min(Math.abs(delta), C.glide) * correction;
      rest = Math.max(0, rest - dt);
      if (stationary || rest > 0) carry = 0;
      else {
        const boost = Math.min(5, Math.abs(delta) / dt) * C.gain;
        carry = dwell >= C.dwell ? damp(carry, 0, C.brake, dt) :
          damp(carry, direction * (C.velocity + boost), boost ? C.response : C.decay, dt);
        target += carry * dt;
      }
    }
    const goal = finite ? settle(scroll, end, dt, manual || rest > 0 || reduced || following) : target;
    const rate = drag?.moved ? M.drag : wheelLock > 0 || following ? M.steer : rest > 0 ? M.spring :
      stationaryTime >= M.settle ? C.snapRate : M.scroll;
    const pull = goal - position;
    const impulse = (speed - rate * pull) * dt;
    const damping = Math.exp(-rate * dt);
    if (reduced) {
      position = Math.round(target);
      speed = bend = 0;
    } else {
      const next = goal + (impulse - pull) * damping;
      position = limit(next);
      speed = position === next ? (speed - rate * impulse) * damping : 0;
      const pressure = smoothstep(Math.abs(speed), M.onset, M.impulse + M.onset);
      bend = damp(bend, sign * Math.sign(speed) * pressure, M.steer, dt);
      if (Math.abs(bend) < M.stop) bend = 0;
    }
    return indexOf(position);
  }

  function align(active: number, phase: number) {
    clear();
    position = target = limit(active);
    previous = phase;
  }

  function clear() {
    previous = distance = drag = null;
    stationaryTime = stop = 0;
    destination = anchor = null;
    direction = 1;
    target = position = speed = carry = bend = rest = wheelLock = 0;
    focusX = focusY = aimX = aimY = 0;
    reading = -1;
    leave();
  }

  const transport: Transport = {
    begin, pull, end, aim, step, update, wheel, clear, align,
    get position() { return position; },
    get speed() { return speed; },
    get bend() { return bend; },
    get focusX() { return focusX; },
    get focusY() { return focusY; },
    get active() { return indexOf(position); },
    get dragging() { return !!drag?.moved; },
  };

  return {
    transport, advance: update, inspect, leave, step,
    focus(index: number) {
      if (!finite) align(index, index);
      drag = null;
      wheelLock = rest = 0;
      reading = index;
    },
    hold(index: number) { reading = index; },
    get tabStop() { return reading < 0 ? transport.active : reading; },
    get focusing() { return rest > 0 && reading === indexOf(target); },
    get inspecting() {
      if (reading >= 0) return reading;
      return dwell >= C.dwell && (link || over === transport.active) ? over : -1;
    },
    suspend() {
      if (finite) return clear();
      drag = null;
      wheelLock = carry = 0;
      reading = -1;
      leave();
      aim(0, 0);
    },
  };
}

export type Coast = ReturnType<typeof createCoast>;
