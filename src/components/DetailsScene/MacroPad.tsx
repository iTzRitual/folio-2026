"use client";

import { useLoader } from "@react-three/fiber";
import { useTheme } from "@/context/ThemeContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { useEffect, useId, useCallback, useRef, useState } from "react";
import { CanvasTexture, ImageLoader, MathUtils, SRGBColorSpace, type MeshBasicMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { skillsData as entries } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { applyCurlShader } from "@/lib/detailsCurl";
import { keyboard as board } from "@/lib/toolkitLayout";
import { paintProfile, profileMaps } from "@/lib/skillKeys";
import { useCurlFade } from "./useCurlFade";
import { PortfolioHtml } from "../PortfolioHtml";

type PadProps = {
  pad: DetailsLayout["tools"]["pad"];
  active: number;
  activate: (n: number) => void;
  ready: boolean;
};
const S = CONFIG.toolkit;

function drawing() {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(board.width * S.DENSITY);
  canvas.height = Math.round(board.height * S.DENSITY);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const ctx = canvas.getContext("2d")!;
  return {
    texture,
    paint(
      art: HTMLImageElement[],
      weights: readonly number[],
      active: number,
      phase: number,
      light: boolean,
      strength: number,
    ) {
      paintProfile(ctx, art, weights, active, phase, light, strength);
      texture.needsUpdate = true;
    },
  };
}

export function MacroPad({ pad, active, activate, ready }: PadProps) {
  const { pxTo3DWidth: unit, pxTo3DHeight: vertical } = useHeroLayout();
  const lastRow = useRef(0);
  const light = useTheme().theme === "Light";
  const accent = useRef({ pointer: false, until: 0 });
  const lightUp = () => {
    accent.current.until = performance.now() + S.TAP_MS;
  };
  const maps = useLoader(ImageLoader, light ? profileMaps.light : profileMaps.dark);
  const { pointerGainRef } = useSceneMotion();
  const statusId = useId();
  const intent = useRef<{ key: number; timer: number } | null>(null);
  const hot = useRef(-1);
  const cancelHover = useCallback(() => {
    if (intent.current) window.clearTimeout(intent.current.timer);
    intent.current = null;
    hot.current = -1;
  }, []);
  const leave = useCallback(() => {
    cancelHover();
    accent.current.pointer = false;
    pointerGainRef.current = 1;
  }, [cancelHover, pointerGainRef]);
  useEffect(() => {
    window.addEventListener("blur", leave);
    return () => {
      window.removeEventListener("blur", leave);
      leave();
    };
  }, [leave]);
  const [surface] = useState(drawing);
  const material = useRef<MeshBasicMaterial>(null);
  const state = useRef({
    weights: entries.map(() => 0),
    elapsed: 0,
    dirty: true,
    selected: -1,
    light,
    strength: 0,
    phase: 1,
  });
  const reduced = usePrefersReducedMotion();
  const { groupRef, twinRef } = useCurlFade((visible, delta) => {
    const ink = material.current;
    if (!visible && (hot.current !== -1 || accent.current.pointer)) leave();
    if (!ready || !ink || !visible) return;
    const current = state.current;
    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    current.elapsed += dt;
    if (active !== current.selected) {
      current.selected = active;
      current.phase = reduced ? 1 : 0;
      current.dirty = true;
    }
    if (current.light !== light) {
      current.light = light;
      current.dirty = true;
    }
    const target = accent.current.pointer || performance.now() < accent.current.until ? 1 : 0;
    if (current.strength !== target) {
      current.strength =
        reduced || Math.abs(target - current.strength) < 0.005
          ? target
          : MathUtils.damp(current.strength, target, target ? S.ON_RATE : S.OFF_RATE, dt);
      current.dirty = true;
    }
    if (current.phase < 1) {
      current.phase = reduced ? 1 : Math.min(1, current.phase + dt / S.ICON_SECONDS);
      current.dirty = true;
    }
    ink.opacity = reduced ? 1 : MathUtils.smoothstep(current.elapsed, 0, CONFIG.copy.DURATION);
    current.weights.forEach((v, i) => {
      const target = active === i ? 1 : hot.current === i && !reduced ? S.PREPRESS : 0;
      if (target === v) return;
      current.dirty = true;
      current.weights[i] =
        reduced || Math.abs(target - v) < 0.005
          ? target
          : MathUtils.damp(v, target, target ? S.PRESS_RATE : S.RELEASE_RATE, dt);
    });
    if (current.dirty) {
      surface.paint(maps, current.weights, active, current.phase, light, current.strength);
      current.dirty = false;
    }
  });
  useEffect(() => () => surface.texture.dispose(), [surface]);
  useEffect(() => {
    const onDigit = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        !/^[1-9]$/.test(e.key) ||
        Number(e.key) > entries.length ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches("input, textarea, select"))) ||
        !ready ||
        !twinRef.current
      )
        return;
      const rect = twinRef.current.getBoundingClientRect();
      if (
        rect.y < 0 ||
        rect.bottom > innerHeight ||
        getComputedStyle(twinRef.current).visibility !== "visible"
      )
        return;
      cancelHover();
      lightUp();
      const next = Number(e.key) - 1;
      if (twinRef.current.contains(document.activeElement))
        twinRef.current.querySelectorAll("button")[next]?.focus({ preventScroll: true });
      activate(next);
    };
    window.addEventListener("keydown", onDigit);
    return () => window.removeEventListener("keydown", onDigit);
  }, [activate, ready, twinRef, cancelHover]);

  const hover = (index: number) => {
    if (!ready || hot.current === index) return;
    cancelHover();
    if (index === active) return;
    hot.current = index;
    intent.current = {
      key: index,
      timer: window.setTimeout(() => {
        if (intent.current?.key === index) {
          cancelHover();
          activate(index);
        }
      }, S.HOVER_MS),
    };
  };
  const select = (index: number) => {
    lightUp();
    cancelHover();
    activate(index);
  };
  const { width, height } = pad;
  const scale = width / board.width;
  return (
    <group ref={groupRef} position={[(width / 2) * unit, (-height / 2) * vertical, 0]}>
      <mesh>
        <planeGeometry args={[width * unit, height * vertical, 1, 24]} />
        <meshBasicMaterial
          ref={material}
          map={surface.texture}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
          onBeforeCompile={applyCurlShader}
        />
      </mesh>
      <PortfolioHtml center>
        <div
          ref={twinRef}
          data-pad=""
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") pointerGainRef.current = S.POINTER_GAIN;
          }}
          onPointerLeave={leave}
          onPointerCancel={leave}
          role="group"
          aria-label={DETAILS_SECTION_HEADINGS.skills}
          style={{ width, height, position: "relative", pointerEvents: "none" }}
        >
          {entries.map((entry, i) => {
            const key = board.keys[i];
            return (
              <button
                type="button"
                key={entry.label}
                style={{
                  left: key.left * scale,
                  top: key.top * scale,
                  width: key.width * scale,
                  height: key.height * scale,
                }}
                aria-label={
                  entry.focus.startsWith(entry.label) ? entry.focus : entry.label + ", " + entry.focus
                }
                aria-controls={statusId}
                aria-pressed={i === active}
                aria-keyshortcuts={String(i + 1)}
                onClick={() => {
                  if (i === active && !reduced) {
                    state.current.weights[i] = S.RETAP;
                    state.current.selected = -1;
                  }
                  select(i);
                }}
                onPointerMove={(event) => {
                  if (event.pointerType === "mouse") {
                    accent.current.pointer = true;
                    hover(i);
                  }
                }}
                onPointerLeave={cancelHover}
                onKeyDown={(event) => {
                  if (event.altKey || event.metaKey || event.ctrlKey) return;
                  const buttons = twinRef.current?.querySelectorAll("button");
                  if (
                    !buttons ||
                    !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  const enter = buttons.length - 1;
                  let next = i;
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    if (i !== enter) next = (i + S.COLUMNS) % enter;
                  } else {
                    const step = event.key === "ArrowRight" ? 1 : -1;
                    if (i === enter)
                      next = lastRow.current * S.COLUMNS + (step < 0 ? S.COLUMNS - 1 : 0);
                    else {
                      lastRow.current = Math.floor(i / S.COLUMNS);
                      next = Math.floor((i + step) / S.COLUMNS) === lastRow.current ? i + step : enter;
                    }
                  }
                  buttons[next].focus({ preventScroll: true });
                }}
                onFocus={() => select(i)}
              />
            );
          })}
          <span id={statusId} aria-live="polite" aria-atomic="true" className="sr-only">
            {entries[active].focus}. {entries[active].line}
          </span>
        </div>
      </PortfolioHtml>
    </group>
  );
}
