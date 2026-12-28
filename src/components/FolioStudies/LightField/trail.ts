import { MathUtils, Vector2, Vector4 } from "three";
import { LIGHT_FIELD as F } from "@/config/studyLightField";

const { damp } = MathUtils;

export function makeTrail() {
  const pointer = new Vector2();
  const previous = new Vector2();
  const reach = new Vector4();
  const nodes = Array.from({ length: F.nodes }, () => new Vector4(0, 0, 0, 0));
  let seen = false;
  let intensity = 0;
  let moved = 0;
  let last = 0;

  function clear() {
    seen = false;
    intensity = moved = last = 0;
    for (const point of nodes) point.z = point.w = 0;
  }

  function move(event: PointerEvent) {
    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
    pointer.set(event.clientX / innerWidth, 1 - event.clientY / innerHeight);
    const time = performance.now() / 1000;
    if (seen) {
      const travel = Math.hypot((pointer.x - previous.x) * innerWidth / innerHeight, pointer.y - previous.y);
      moved += travel;
      if (time - last > .38 && travel > .27) clear();
    }
    if (!seen) {
      for (const point of nodes) point.set(pointer.x, pointer.y, 0, 0);
      seen = true;
    }
    previous.copy(pointer);
    last = time;
  }

  function bind() {
    const signal = new AbortController();
    const settings = { passive: true, signal: signal.signal };
    window.addEventListener("pointermove", move, settings);
    document.documentElement.addEventListener("pointerleave", clear, settings);
    window.addEventListener("blur", clear, settings);
    return () => signal.abort();
  }

  function advance(dt: number, aspect: number) {
    const target = 1 - Math.exp(-moved / (Math.max(dt, .006) * F.speed));
    moved = 0;
    intensity = Math.max(intensity * Math.exp(-dt * F.decay), target);
    let loX = Infinity, hiX = -Infinity, loY = Infinity, hiY = -Infinity;
    let power = 0;
    const head = nodes[0];
    head.x = damp(head.x, pointer.x, F.head, dt);
    head.y = damp(head.y, pointer.y, F.head, dt);
    head.z = damp(head.z, intensity, F.trace, dt);
    head.w = intensity;
    for (let i = 0; i < nodes.length; i++) {
      const point = nodes[i];
      if (i > 0) point.lerp(nodes[i - 1], 1 - Math.exp(-dt * F.trace));
      const radius = F.reach * (.53 + Math.sqrt(point.z));
      loX = Math.min(loX, point.x - radius / aspect);
      hiX = Math.max(hiX, point.x + radius / aspect);
      loY = Math.min(loY, point.y - radius);
      hiY = Math.max(hiY, point.y + radius);
      power = Math.max(power, point.z);
    }
    reach.set(loX, loY, hiX, hiY);
    return power > F.tail ? power : 0;
  }

  return { bind, clear, advance, nodes, reach, pointer };
}
