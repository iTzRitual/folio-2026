"use client";

import { Text, useEnvironment, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  type BufferGeometry, Color, Euler, Group, MathUtils, Mesh,
  MeshBasicMaterial, ShaderMaterial, Vector2, Vector4,
} from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { PRISM } from "@/config/studyPrism";
import { useAnimationContext } from "@/context/AnimationContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useSceneMotion } from "@/context/SceneMotionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { desktopSheetTop, detailsEntryOffset } from "@/lib/detailsLayout";
import { sweepUniforms } from "@/lib/themeSweep";
import type { OutlinedText } from "@/lib/troikaText";
import { Caption } from "./Caption";
import { fragmentShader, vertexShader } from "./glass";
import { createOptics } from "./optics";

useGLTF.setDecoderPath("/draco/");

const { smoothstep, smootherstep, lerp } = MathUtils;
const depth = (CONFIG.scene.CAMERA_REST_Z - CONFIG.model.DEPTH_Z) / CONFIG.scene.CAMERA_REST_Z;
const order = CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER;

export default function Prism() {
  const { nodes } = useGLTF(CONFIG.model.MODEL_URL);
  const environment = useEnvironment({ files: CONFIG.workstation.ENVIRONMENT_URL });
  const { skullRotation: { x, y, z } } = useDebugSettings();
  const { qualityTier } = useSceneCapabilities();
  const resolution = qualityTier === "low" ? PRISM.lowResolution : PRISM.resolution;
  const optics = useMemo(() => createOptics(nodes.Sphere as Mesh, new Euler(x, y, z)), [nodes, x, y, z]);
  const glass = useMemo(() => new ShaderMaterial({
    uniforms: {
      ...sweepUniforms,
      uFront: { value: optics.front.texture },
      uBack: { value: optics.back.texture },
      uTitle: { value: optics.title.texture },
      uEnvironment: { value: environment },
      uInk: { value: new Color() },
      uLetterBox: { value: new Vector4() },
      uPageTop: { value: 0 },
      uLight: { value: new Vector2() },
      uCut: { value: 0 },
      uPresence: { value: 0 },
      uFlash: { value: 0 },
      uBloom: { value: 0 },
    },
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
  }), [optics, environment]);
  useEffect(() => () => optics.dispose(), [optics]);
  useEffect(() => () => glass.dispose(), [glass]);

  const { viewport, leftX, titleFontSize, titleY, pxTo3DWidth, viewportMinDimension, marginY } = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef, revealProgressRef, loopProgressRef } = useHeroTransition();
  const { pointerRef } = useSceneMotion();
  const reduced = usePrefersReducedMotion();
  const title = useRef<Group>(null);
  const word = useRef<OutlinedText>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const html = useRef<HTMLHeadingElement>(null);
  const field = useRef<Mesh<BufferGeometry, ShaderMaterial>>(null);
  const phase = useRef({ intro: 0, progress: 0, presence: 0 });
  const width = useRef(0);
  const titleColor = useSweptColor("textPrimary", title, hex => {
    ink.current?.color.set(hex);
    if (word.current) word.current.outlineColor = hex;
  });

  useFrame(({ gl, clock }, delta) => {
    const group = title.current;
    const sheet = field.current;
    const text = word.current;
    const material = ink.current;
    if (!group || !sheet || !text || !material) return;
    const state = phase.current;
    const p = progressRef.current;
    state.progress = p;
    if (!startTrigger) state.intro = 0;
    else if (reduced || loopProgressRef.current > 0) state.intro = 1;
    else if (state.intro < 1) {
      const elapsed = state.intro + Math.min(delta, .1) / PRISM.introDuration;
      state.intro = Math.min(1, Math.max(elapsed, smoothstep(p, 0, .24)));
    }
    state.presence = startTrigger && width.current > 0 ? 1 - caseStudyStage.dim : 0;
    group.visible = state.presence > 0;
    const end = reduced ? PRISM.reducedEnd : PRISM.afterglowEnd;
    sheet.visible = group.visible && p < end && revealProgressRef.current === 0;
    if (html.current && html.current.hidden === group.visible) html.current.hidden = !group.visible;
    if (!group.visible) return;
    material.opacity = state.presence;
    const intro = (1 - state.intro) ** 3;
    const fit = smoothstep(p, 0, PRISM.titleFitEnd);
    const scale = lerp(1, CONFIG.title.TARGET_SCALE, fit);
    const settledX = leftX + width.current * CONFIG.title.TARGET_SCALE / 2
      - titleFontSize * CONFIG.title.VISUAL_FONT_CORRECTION_X;
    const settledY = titleY + viewport.height * CONFIG.heroLayout.TITLE_Y_MULTIPLIER;
    const restY = viewport.height * (.5 - PRISM.titleCenter) + titleFontSize / 2;
    const rise = lerp(p, smoothstep(p, 0, 1), .65);
    group.position.set(settledX * fit, lerp(restY, settledY, rise) - intro * titleFontSize * .18, 0);
    if (group.scale.x !== scale || !html.current?.style.transform) {
      group.scale.setScalar(scale);
      if (html.current) html.current.style.transform = `translateX(-50%) scale(${scale})`;
    }
    if (!sheet.visible) return;

    const depart = smootherstep(p, PRISM.exitStart, PRISM.exitEnd);
    const lift = reduced ? 0 : smoothstep(p, .16, PRISM.exitEnd);
    const returning = loopProgressRef.current;
    const arrival = returning && !reduced ? 1 - smootherstep(returning, .25, 1) : 0;
    const motion = reduced ? 0 : 1 - depart;
    const mx = (pointerRef.current.x * 2 - 1) * motion;
    const my = (pointerRef.current.y * 2 - 1) * motion;
    const angle = reduced ? 0 : PRISM.exitYaw * depart - PRISM.introYaw * (intro + arrival);
    const pitch = -my * PRISM.pointerPitch;
    const yaw = PRISM.yaw + mx * PRISM.pointerYaw + angle;
    optics.capture(gl, text, pitch, yaw, PRISM.roll - .1 * angle, resolution);
    const zoom = 1 - .24 * intro - .13 * arrival - (reduced ? 0 : PRISM.exitZoom * depart);
    const size = viewportMinDimension * PRISM.skullHeight * PRISM.fieldWidth * zoom;
    const sx = viewport.height * (mx * PRISM.pointerTravel + PRISM.exitTravel * lift);
    const sy = viewport.height * (.5 - PRISM.skullCenter + my * PRISM.pointerTravel * .5 + lift * PRISM.exitLift - intro * .07);
    sheet.position.set(sx * depth, sy * depth, CONFIG.model.DEPTH_Z);
    sheet.scale.setScalar(size * depth);

    const w = width.current * scale * PRISM.titlePadding;
    const h = titleFontSize * scale * PRISM.titlePadding;
    const u = sheet.material.uniforms;
    u.uInk.value.copy(material.color);
    u.uPageTop.value = .5 + CONFIG.detailsLayout.TARGET_BASE_Y_MULT
      + (desktopSheetTop(viewport.height, marginY) - detailsEntryOffset(viewport.height, p)) / viewport.height;
    u.uLetterBox.value.set(
      .5 + (sx - group.position.x) / w,
      .5 + (sy - group.position.y + titleFontSize * scale / 2) / h,
      size / w,
      size / h,
    );
    const drift = reduced ? 0 : Math.sin(clock.elapsedTime * CONFIG.model.IDLE_ROTATION_SPEED);
    u.uLight.value.set(mx * .12 + drift * .038, my * .12);
    u.uCut.value = reduced ? 0 : PRISM.splitDistance * (smoothstep(p, PRISM.splitStart, PRISM.splitEnd) + intro * .78);
    const fade = reduced ? smoothstep(p, 0, end) : smoothstep(p, .49, PRISM.exitEnd);
    u.uPresence.value = state.presence * smoothstep(state.intro, 0, .28) * (1 - fade);
    u.uBloom.value = state.presence * smoothstep(state.intro, 0, .4) * (1 - smoothstep(p, reduced ? 0 : .18, end));
    u.uFlash.value = reduced ? 0 : intro + 4 * depart * (1 - depart);
  }, -2);

  return (
    <>
      <group ref={title}>
        <Text
          ref={word}
          anchorX="center"
          anchorY="top"
          renderOrder={order}
          font={FONTS.karlaExtraBold}
          fontSize={titleFontSize}
          letterSpacing={PRISM.titleSpacing}
          lineHeight={1}
          outlineWidth={PRISM.titleOutline}
          outlineColor={titleColor}
          onSync={(mesh: Mesh) => {
            const box = mesh.geometry.boundingBox;
            if (box) width.current = box.max.x - box.min.x;
            optics.invalidate();
          }}
        >
          {heroContent.title}
          <meshBasicMaterial ref={ink} transparent color={titleColor} />
        </Text>
        <PortfolioHtml as="div" className="pointer-events-auto">
          <h1
            ref={html}
            data-hero-title=""
            className="m-0 origin-top whitespace-nowrap font-karla font-extrabold leading-none text-transparent"
            style={{ fontSize: titleFontSize / pxTo3DWidth, letterSpacing: `${PRISM.titleSpacing}em` }}
          >
            {heroContent.title}
          </h1>
        </PortfolioHtml>
      </group>
      <Caption item="roles" phase={phase} reduced={reduced} />
      <Caption item="subtitle" phase={phase} reduced={reduced} />
      <Caption item="hint" phase={phase} reduced={reduced} />
      <mesh ref={field} renderOrder={order + 1} raycast={() => null}>
        <planeGeometry />
        <primitive object={glass} attach="material" />
      </mesh>
    </>
  );
}
