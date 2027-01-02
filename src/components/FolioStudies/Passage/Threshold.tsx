import { useFrame } from "@react-three/fiber";
import { useLenis } from "lenis/react";
import { useCallback, useEffect, useRef } from "react";
import { Vector2, Vector3, type Group } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { loadSession } from "@/components/Skate/loadSession";
import { sceneStops } from "@/components/RecordContact/settleScroll";
import { CONFIG } from "@/config/constants";
import { PASSAGE as P } from "@/config/studyPassage";
import { SPACE } from "@/config/studySpace";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { rootScrollLock } from "@/lib/rootScrollLock";
import type { NotesProps } from "../Composition/types";
import type { Passage } from "./passage";
import styles from "./threshold.module.css";

const { aim, reveal } = P;

type Props = NotesProps & { passage: Passage; compact: boolean; stacked: boolean };

export function Threshold({ frame, passage, compact, stacked }: Props) {
  const { motion, destination, style } = passage;
  const { action, cue } = P.labels[destination];
  const anchor = useRef<Group>(null);
  const target = useRef<HTMLButtonElement>(null);
  const indicator = useRef<SVGCircleElement>(null);
  const last = useRef({ radius: -1, charge: -1, phase: "", over: false, key: false, direct: false });
  const point = useRef(new Vector3());
  const pixels = useRef(new Vector2());
  const { size, viewport, pxTo3DHeight } = useHeroLayout();
  const { revealProgressRef, loopProgressRef, workstationReady } = useHeroTransition();
  const lenis = useLenis();
  const { inputMode } = useSceneCapabilities();
  const layer = stacked ? CONFIG.header.HTML_Z_INDEX : 5;
  const touchCue = stacked || compact || inputMode === "coarse";
  const threshold = stacked ? CONFIG.mobile.STUDIO.STACKED.holdThreshold
    : style && !touchCue ? SPACE.close.fade : reveal.threshold;
  const origin = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const touching = useRef(false);
  const reduced = usePrefersReducedMotion();
  const entry = useFolioStudy()?.studioEntry;
  const preload = () => {
    if (destination === "ride") void loadSession().catch(() => {});
  };

  useEffect(() => {
    const signal = new AbortController();
    const settings = { signal: signal.signal };
    const clear = () => { held.current = false; };
    window.addEventListener("pointerdown", clear, { ...settings, capture: true });
    window.addEventListener("touchstart", clear, { ...settings, capture: true, passive: true });
    window.addEventListener("click", event => {
      if (!held.current || !event.detail) return;
      clear();
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { ...settings, capture: true });
    const interrupt = () => { if (!motion.automatic) motion.cancel(); };
    window.addEventListener("blur", interrupt, settings);
    window.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        if (motion.automatic) motion.reset();
        else motion.cancel();
      }
    }, settings);
    window.addEventListener("wheel", interrupt, { ...settings, passive: true });
    return () => {
      signal.abort();
      motion.reset();
    };
  }, [motion]);

  const jump = useCallback(() => {
    const spacer = document.querySelector<HTMLElement>("[data-record-distance]");
    if (!spacer || rootScrollLock.active) return false;
    held.current = touching.current && !last.current.direct;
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
    const enabled = f.entry > aim.enter && f.progress < threshold && f.alpha > aim.enter
      && loopProgressRef.current === 0 && !rootScrollLock.active && (compact || passage.ready());
    const arrived = revealProgressRef.current >= reveal.unlock;
    if (motion.phase === "rest") info.direct = false;
    entry?.begin(motion, passage.ready());
    const automatic = entry?.playing;
    const instant = (compact && !motion.automatic) || reduced || info.direct;
    const waiting = destination === "studio" && motion.phase === "joining" && !workstationReady.current && !enabled;
    motion.step(waiting ? 0 : delta, instant, enabled || !!automatic, arrived, automatic ? entry.arrive : jump);
    if (automatic && motion.phase === "rest") entry.arrive();
    const visible = enabled && !motion.covered;
    const away = f.progress >= threshold && !rootScrollLock.active && loopProgressRef.current === 0;
    if (hit.hidden === (visible || away)) hit.hidden = !(visible || away);
    if (away !== hit.hasAttribute("data-folded")) hit.toggleAttribute("data-folded", away);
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
        if (touchCue) hit.style.setProperty("--charge", String(stacked ? motion.tension : motion.charge));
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
      <PortfolioHtml center className="pointer-events-none" zIndexRange={[layer, layer]}>
        <button ref={target} hidden type="button" className={styles.target}
          aria-label={action} data-reading-section="hero" data-stacked={stacked || undefined} data-passage={destination} data-transition={style}
          data-scene-action={style && !touchCue ? action : undefined} data-scene-hold={style ? cue : undefined}
          onPointerEnter={event => { last.current.over = event.pointerType !== "touch"; preload(); }}
          onPointerLeave={() => { last.current.over = false; }}
          onFocus={event => { last.current.key = event.currentTarget.matches(":focus-visible"); preload(); }}
          onBlur={() => { last.current.key = false; motion.release(); }}
          onContextMenu={event => { if (touchCue) event.preventDefault(); }}
          onPointerMove={event => {
            if (event.pointerType !== "touch" || motion.phase !== "charge") return;
            if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 10) motion.cancel();
          }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            touching.current = event.pointerType === "touch";
            origin.current = { x: event.clientX, y: event.clientY };
            if (event.pointerType !== "touch") event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            if (stacked && event.target !== event.currentTarget) passage.impact.set(0, 0);
            else if (passage.foreground && motion.charge === 0) {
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
          {style && touchCue && (
            <span aria-hidden="true" className={styles.cue}>
              <span data-fill={`[ ${cue} ]`}>[ {cue} ]</span>
            </span>
          )}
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
