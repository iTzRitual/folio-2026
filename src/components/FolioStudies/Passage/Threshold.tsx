import { useFrame } from "@react-three/fiber";
import { useLenis } from "lenis/react";
import { useCallback, useEffect, useRef } from "react";
import { Vector2, Vector3, type Group } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { loadSession } from "@/components/Skate/loadSession";
import { sceneStops } from "@/components/RecordContact/settleScroll";
import { PASSAGE as P } from "@/config/studyPassage";
import { SPACE } from "@/config/studySpace";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { rootScrollLock } from "@/lib/rootScrollLock";
import type { NotesProps } from "../Composition/types";
import type { Passage } from "./passage";
import styles from "./threshold.module.css";

const { aim, reveal } = P;

export function Threshold({ frame, passage }: NotesProps & { passage: Passage }) {
  const { motion, destination, style } = passage;
  const { action, cue } = P.labels[destination];
  const anchor = useRef<Group>(null);
  const target = useRef<HTMLButtonElement>(null);
  const indicator = useRef<SVGCircleElement>(null);
  const last = useRef({ radius: -1, charge: -1, phase: "", over: false, key: false, direct: false });
  const point = useRef(new Vector3());
  const pixels = useRef(new Vector2());
  const { size, viewport, pxTo3DHeight } = useHeroLayout();
  const { revealProgressRef, loopProgressRef } = useHeroTransition();
  const lenis = useLenis();
  const reduced = usePrefersReducedMotion();
  const preload = () => {
    if (destination === "ride") void loadSession().catch(() => {});
  };

  useEffect(() => {
    const signal = new AbortController();
    const settings = { signal: signal.signal };
    window.addEventListener("blur", motion.cancel, settings);
    window.addEventListener("keydown", event => {
      if (event.key === "Escape") motion.cancel();
    }, settings);
    window.addEventListener("wheel", motion.cancel, { ...settings, passive: true });
    return () => {
      signal.abort();
      motion.reset();
    };
  }, [motion]);

  const jump = useCallback(() => {
    const spacer = document.querySelector<HTMLElement>("[data-record-distance]");
    if (!spacer || rootScrollLock.active) return false;
    const { desk } = sceneStops(spacer);
    if (lenis?.limit) lenis.scrollTo(desk, { immediate: true, force: true });
    else window.scrollTo({ top: desk, behavior: "instant" });
    return true;
  }, [lenis]);

  useFrame((_, delta) => {
    const f = frame.current;
    const node = anchor.current;
    const hit = target.current;
    if (!node || !f || !hit) return;
    const info = last.current;
    const enabled = f.entry > aim.enter && f.progress < (style ? SPACE.close.fade : reveal.threshold) && f.alpha > aim.enter
      && loopProgressRef.current === 0 && !rootScrollLock.active && passage.ready();
    const arrived = revealProgressRef.current >= reveal.unlock;
    if (motion.phase === "rest") info.direct = false;
    const instant = reduced || info.direct;
    motion.step(delta, instant, enabled, arrived, jump);
    const visible = enabled && !motion.covered;
    if (hit.hidden === visible) hit.hidden = !visible;
    if (!visible) info.over = info.key = false;
    if (info.phase !== motion.phase) {
      hit.dataset.state = info.phase = motion.phase;
    }
    const height = f.glassHeight;
    const x = f.glassX + height * SPACE.glass.offsetX;
    const y = f.glassY + height * SPACE.glass.offsetY;
    if (visible) {
      node.position.set(x, y, 0);
      const radius = Math.max(aim.floor, Math.round(height / pxTo3DHeight));
      if (info.radius !== radius) {
        hit.style.height = radius + "px";
        hit.style.width = Math.max(aim.floor, radius * aim.width) + "px";
        if (!style) hit.style.setProperty("--rim", radius * aim.rim + "px");
        info.radius = radius;
      }
      if (info.charge !== motion.charge) {
        if (style) hit.dataset.charge = String(motion.charge);
        else if (indicator.current) indicator.current.style.strokeDashoffset = String(1 - motion.charge);
        info.charge = motion.charge;
      }
    }
    point.current.set(.5 + x / viewport.width, .5 + y / viewport.height, height / viewport.height);
    pixels.current.set(size.width, size.height);
    passage.update(point.current, pixels.current, info.over || info.key, delta, instant);
  }, -.5);

  return (
    <group ref={anchor}>
      <PortfolioHtml center className="pointer-events-none" zIndexRange={[5, 5]}>
        <button ref={target} hidden type="button" className={styles.target}
          aria-label={action} data-passage={destination} data-transition={style}
          data-scene-action={style ? action : undefined} data-scene-hold={style ? cue : undefined}
          onPointerEnter={event => { last.current.over = event.pointerType !== "touch"; preload(); }}
          onPointerLeave={() => { last.current.over = false; }}
          onFocus={event => { last.current.key = event.currentTarget.matches(":focus-visible"); preload(); }}
          onBlur={() => { last.current.key = false; motion.release(); }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            if (passage.foreground && motion.charge === 0) {
              const rect = event.currentTarget.getBoundingClientRect();
              passage.impact.set(
                (event.clientX - rect.x - rect.width * .5) / rect.height,
                .5 - (event.clientY - rect.y) / rect.height,
              );
            }
            motion.begin();
          }}
          onLostPointerCapture={motion.release}
          onPointerCancel={motion.cancel} onPointerUp={motion.release}
          onClick={event => {
            if (event.detail || motion.phase !== "rest") return;
            last.current.direct = true;
            passage.impact.set(0, 0);
            motion.begin(true);
          }}
        >
          {!style && <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="48" strokeOpacity=".22" />
            <circle ref={indicator} cx="50" cy="50" r="48" pathLength="1" strokeDasharray="1" strokeDashoffset="1" />
          </svg>}
          {!style && <span aria-hidden="true" className={styles.tag}>
            <span className={styles.hold}>{cue}</span>
            <span className={styles.key}>{action}</span>
          </span>}
        </button>
      </PortfolioHtml>
    </group>
  );
}
