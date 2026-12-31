import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type RefObject } from "react";
import { MathUtils, Vector2, type Camera, type Group, type WebGLRenderer } from "three";
import { SCENE_HINTS } from "@/config/sceneHints";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { isCaseStudyActive } from "@/lib/caseStudyStage";
import { rootScrollLock } from "@/lib/rootScrollLock";
import { createScanClock, discovered } from "@/lib/sceneHints";
import { createHintPass } from "./pass";

function createSceneHints(portrait: boolean) {
  const pass = createHintPass(portrait);
  const { items, source, paper } = pass;
  const { damp, smoothstep } = MathUtils;
  const desk = createScanClock();
  const cv = createScanClock();
  const sleeve = items.find(item => item.key === "sleeve");
  const cursor = new Vector2(-Infinity, -Infinity);
  let point: EventTarget | null = null;
  let active: ReturnType<typeof createScanClock> | undefined;

  function listen() {
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    const away = () => {
      point = null;
      cursor.set(-Infinity, -Infinity);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return away();
      point = event.target;
      cursor.set(event.clientX, event.clientY);
    };
    document.addEventListener("pointermove", move, options);
    document.addEventListener("pointerover", move, options);
    document.addEventListener("pointerout", event => { if (!event.relatedTarget) away(); }, options);
    window.addEventListener("blur", away, options);
    return () => {
      controller.abort();
      pass.dispose();
    };
  }

  function idle() {
    if (!active) return;
    active.leave();
    active = undefined;
    for (const item of items) item.hide();
    paper.hide();
  }

  function draw(gl: WebGLRenderer, camera: Camera, width: number, height: number, dt: number,
    room: Group | null, reduced: boolean) {
    if (!room?.visible || rootScrollLock.active || isCaseStudyActive() || !width || !height) return idle();
    const focus = document.activeElement;
    let clock: typeof desk | undefined;
    let hovered = false;
    for (const item of items) {
      if (!item.ready() || item.key === "rack" && !item.button?.hasAttribute("data-desk-rack")) {
        item.hide();
        continue;
      }
      clock = item.key === "record" || item.key === "back" ? cv : desk;
      item.project(room, camera, width, height);
      item.hovered = point === item.button || (focus === item.button && !!focus?.matches(":focus-visible"));
      if (item.hovered) hovered = true;
      if (item.key === "screen" || item.key === "record" || item.key === "cabinetPlayer") {
        source.set(item.x + item.w * .5, item.y + item.h * (item.key === "record" ? .5 : .41));
      }
    }
    if (!clock) return idle();
    if (clock !== active) active?.leave();
    active = clock;
    const { reach, approach, release, trail, maxStep } = SCENE_HINTS;
    const step = Math.min(maxStep, dt);
    clock.advance(step);
    if (!reduced && clock.time < 0) return;
    const farX = Math.max(source.x, width - source.x);
    const farY = Math.max(source.y, height - source.y);
    const range = Math.hypot(farX, farY) / Math.min(width, height);
    const scan = !reduced && clock.radius < range + trail;
    if (scan && clock === cv) paper.project(room, camera, width, height);
    else paper.hide();
    for (const item of items) {
      const { spec, key, x, y, w, h } = item;
      if (!item.enabled || !spec || !key || x > width || x+w < 0 || y > height || y+h < 0) continue;
      let show = key !== "back" && !(key === "sleeve" && item.button?.hasAttribute("data-side-cover"));
      if (key === "rack") {
        const start = Math.max(0, x);
        const end = Math.min(x+w, sleeve?.enabled ? sleeve.x : width);
        show = end - start >= 40;
        item.u = (start + end) * .5;
      }
      if (key === "player" && sleeve?.enabled && sleeve.u > 14) {
        const end = Math.min(x+w, sleeve.x);
        const start = Math.max(x, 0);
        if (end - start < 64) show = false;
        item.u = (end + start) * .5;
        item.v = y + h * .49;
      }
      if (!show && !scan) continue;
      const dx = Math.max(0, Math.abs(cursor.x - x - w*.5) - w*.48);
      const dy = Math.max(0, Math.abs(cursor.y - y - h*.5) - h*.47);
      const over = item.hovered;
      const strength = over ? 1 : hovered ? 0 : 1 - smoothstep(Math.hypot(dx, dy), 0, reach);
      item.heat = reduced ? +over : damp(item.heat, +over, over ? approach : release, step);
      item.approach = reduced ? +over : damp(item.approach, strength, approach, step);
      const delay = portrait && key === "deck" ? .49 : spec.delay;
      const opacity = show ? reduced ? 1 : smoothstep(clock.time - delay * .22, -.02, .33) : 0;
      pass.pack(item, opacity, discovered.seen(key) ? SCENE_HINTS.visitedBrightness : 1);
    }
    pass.draw(gl, camera, width, height, scan ? clock.radius : null);
  }

  return { listen, draw };
}

export function SceneHints({ room, portrait }: { room: RefObject<Group | null>; portrait: boolean }) {
  const reduced = usePrefersReducedMotion();
  const hints = useMemo(() => createSceneHints(portrait), [portrait]);
  useEffect(() => hints.listen(), [hints]);
  useFrame(({ gl, camera, size }, dt) => {
    hints.draw(gl, camera, size.width, size.height, dt, room.current, reduced);
  }, 2);
  return null;
}
