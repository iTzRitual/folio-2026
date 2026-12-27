"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MathUtils, Vector3, Vector4, type Group, type Mesh, type MeshBasicMaterial } from "three";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import type { CvFilmProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { OPTIC } from "@/config/studyOptic";
import { RELAY } from "@/config/studyRelay";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectsData } from "@/data/content";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { LINK_ARROW_URL, useColorTexture } from "@/hooks/useColorTexture";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { projectProjection } from "@/lib/projectGallery";
import { createOptic, filmClearance, OpticLink, updateFilmLink } from "../Optic";
import { apertureFragment, apertureVertex } from "./aperture";
import { relayPath, stripLayout } from "./path";

const { damp, lerp, clamp, smoothstep } = MathUtils;
const S = RELAY.strip;
const C = CONFIG.cvProjects;
const P = CONFIG.projectPreview;
const count = projectsData.length;
const opening = Math.max(0, projectsData.findIndex(project => project.slug === S.opening));

function createPane() {
  const optic = createOptic();
  const aperture = new Vector4();
  const touch = new Vector3();
  return {
    ...optic,
    aperture, touch,
    uniforms: { ...optic.uniforms, uWindow: { value: aperture }, uTouch: { value: touch } },
  };
}

export default function Film({ stage, layout, active, selection, link, from, origin }: CvFilmProps & { layout: DetailsLayout }) {
  const { size, viewport, leftX, rightX, pxTo3DWidth: unit } = useHeroLayout();
  const relay = useFolioStudy()!.relay!;
  const { progressRef, revealProgressRef, loopProgressRef } = useHeroTransition();
  const ready = useFontsReady();
  const reduced = usePrefersReducedMotion();
  const stills = useProjectPreviewTextures();
  const strip = useMemo(() => stripLayout(layout, (rightX - leftX) / unit, size.height, ready),
    [layout, leftX, rightX, unit, ready, size.height]);
  const [panes] = useState(() => projectsData.map(createPane));
  const meshes = useRef<(Mesh | null)[]>([]);
  const anchors = useRef<(HTMLAnchorElement | null)[]>([]);
  const weights = useRef(projectsData.map((_, index) => Number(index === opening)));
  const arrow = useColorTexture(LINK_ARROW_URL);
  const marker = useRef<MeshBasicMaterial>(null);
  const { inputMode } = useSceneCapabilities();
  const [choice, choose] = useState(opening);
  const title = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const group = useRef<Group>(null);
  const controls = useRef<HTMLDivElement>(null);
  const target = useRef<Group>(null);
  const motion = useRef({ x: 0, y: 0, scroll: 0, hovered: false, allowed: false, visible: false, open: 1, keyboard: false, last: 0 });
  const color = useSweptColor("textBody", title, useCallback(hex => {
    ink.current?.color.set(hex);
    marker.current?.color.set(hex);
  }, []));
  const paint = useCallback((hex: string) => panes.forEach(pane => pane.background(hex)), [panes]);
  const bg = useSweptColor("bg", group, paint);
  useLayoutEffect(() => paint(bg), [paint, bg]);
  useEffect(() => {
    if (!reduced) return panes[0].reel.preload(0);
  }, [panes, reduced]);
  useEffect(() => () => {
    panes.forEach(pane => pane.reel.clear());
    relay.illuminate(null, false, 1);
  }, [panes, relay]);

  useFrame(({ pointer }, delta) => {
    const node = group.current;
    const m = motion.current;
    if (!node) return;
    const fold = (origin.current - curlUniforms.uCurlFoldY.value) / unit;
    if (!node.visible && m.open === 0 && fold >= stage.block) return;
    const dt = Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const p = progressRef.current;
    const manual = selection.current.manualAt !== null && !selection.current.focused;
    const cv = link.current;
    const pressed = cv?.matches(":active") ?? false;
    const current = Math.max(selection.current.active, 0);
    const width = stage.previewWidth;
    const height = width / P.ASPECT;
    const shift = ((stage.rows - 1) / 2 - current) * stage.step * C.FOLLOW_Y;
    const x = manual ? width * C.FOLLOW_X * pointer.x : 0;
    const y = clamp(shift, -height * C.MAX_SHIFT, height * C.MAX_SHIFT);
    if (!pressed) {
      m.x = reduced ? 0 : damp(m.x, x, P.VELOCITY_SMOOTHING, dt);
      m.y = reduced ? 0 : damp(m.y, y, P.VELOCITY_SMOOTHING, dt);
    }
    const bottom = (origin.current - curlUniforms.uCurlBottomY.value) / unit;
    const path = relayPath(strip, stage, p, fold, bottom, origin.current / unit, m.y, reduced);
    const rest = reduced || m.open === 0;
    const travel = origin.current - m.scroll;
    const speed = 2 * travel / (viewport.height * Math.max(delta, .0001));
    const auto = path.join === 1 && selection.current.manualAt === null;
    const advance = auto ? Math.min(S.maxAdvance, Math.abs(travel) / (stage.step * unit * S.rowTravel)) : 0;
    m.scroll = origin.current;
    m.visible = relay.intro > 0 && !revealProgressRef.current && width > 0 &&
      (path.join < 1 || path.room >= (m.visible ? 0 : stage.fontSize * C.REENTRY_GAP_EM));
    const step = m.visible ? dt / OPTIC.OPEN_SECONDS : -dt / C.EXIT_SECONDS;
    m.open = reduced || path.room < -stage.fontSize || path.join < 1
      ? Number(m.visible) : clamp(m.open + step, 0, 1);
    const clearance = path.join === 1 ? filmClearance(stage, fold, height) : 1;
    const gather = smoothstep(p, ...S.open);
    const close = smoothstep(p, ...S.close);
    const loop = loopProgressRef.current;
    const show = loop > 0 ? smoothstep(loop, ...RELAY.loop.strip) : smoothstep(relay.intro, RELAY.intro.strip, .86);
    const allowed = gather === 0 && show > .64 && m.visible;
    if (controls.current && controls.current.hidden === allowed) controls.current.hidden = !allowed;
    if (m.allowed && !allowed) {
      m.hovered = false;
      m.keyboard = false;
    }
    if (gather === 1 && choice !== opening) choose(opening);
    m.allowed = allowed;
    if (!m.open || !clearance) {
      if (node.visible) {
        node.visible = false;
        panes.forEach(pane => pane.reel.clear());
        relay.illuminate(null, false, 1);
      }
      if (cv && !cv.hidden) cv.toggleAttribute("hidden", true);
      return;
    }
    node.visible = true;
    const reveal = selection.current.active >= 0 && path.join === 1 && m.visible;
    const selected = choice;
    const follow = reduced || m.keyboard ? 1 : 1 - Math.exp(-S.response * dt);
    const posterKey = projectsData[gather > .5 ? 0 : selected].preview;
    relay.illuminate(stills[posterKey] ?? null, m.hovered && allowed && !reduced, follow);
    const offset = path.x + m.x * path.join;
    let cursor = strip.start;
    for (let i = 0; i < count; i++) {
      const pane = panes[i];
      const mesh = meshes.current[i];
      if (!mesh) continue;
      const lead = i === 0;
      weights.current[i] = lerp(weights.current[i], Number(i === selected), follow);
      const weight = lerp(weights.current[i], Number(lead), reduced ? path.join : gather);
      const span = lerp(strip.tab, strip.opened, weight);
      const center = cursor + span * .5;
      cursor += span + strip.gap;
      const transit = reduced && path.join < 1 ? 1 - gather : 1;
      const opacity = show * transit * (lead ? 1 : 1 - close);
      const item = lead && path.join === 1 ? current : i;
      if (lead) {
        if (path.join < 1 && m.last !== 0) pane.reel.clear();
        m.last = item;
      }
      const poster = stills[projectsData[item].preview];
      const playing = (lead && gather > 0) || (i === selected && weights.current[i] > .72);
      if (opacity === 0 || path.height <= 0) {
        if (pane.uniforms.uFrom.value) pane.reel.clear();
        if (lead) cv?.toggleAttribute("hidden", true);
        mesh.visible = false;
        continue;
      }
      const displayed = pane.reel.advance(item, poster, dt, reduced || !playing, lead && pressed, advance);
      mesh.visible = displayed !== null;
      if (lead) updateFilmLink(cv, displayed, reveal, path.scale);
      const paneWidth = lead ? lerp(span, path.width, path.pass) : span;
      const paneX = lead ? lerp(center, offset, path.pass) : center + strip.tab * close;
      const h = path.height;
      const inset = Math.max(.001, P.ASPECT - paneWidth / h);
      const bias = clamp((S.crops[i] - .5) * P.ASPECT / inset, -.39, .39);
      pane.aperture.set(Math.min(P.ASPECT, paneWidth / h), bias, opacity, 1 - weight);
      const touch = pane.touch;
      const light = reduced ? 0 : relay.focus * weight;
      if (light > .001) {
        const px = pointer.x * size.width / (2 * projectProjection) + (layout.bodyColumnOffset + layout.bodyMaxWidth) / 2;
        const py = pointer.y * size.height / (2 * projectProjection) - origin.current / unit;
        touch.set(
          lerp(touch.x, clamp((px - paneX) / h, -.8, .8), follow),
          lerp(touch.y, clamp((py + path.y) / h, -.5, .5), follow),
          light,
        );
      } else touch.set(0, 0, 0);
      pane.draw(m.open, clearance, pointer, speed, dt, reduced, rest);
      mesh.position.set(paneX * unit, -path.y * unit, 0);
      mesh.scale.setScalar(h * unit);
      if (lead && target.current) target.current.position.copy(mesh.position);
      const anchor = anchors.current[i];
      if (anchor && allowed) {
        const pixels = (span + strip.gap) * projectProjection;
        const start = (cursor - strip.start - span - strip.gap) * projectProjection;
        const scale = pixels / (strip.opened * projectProjection);
        const transform = `translateX(${start.toFixed(2)}px) scaleX(${scale.toFixed(5)})`;
        if (anchor.style.transform !== transform) anchor.style.transform = transform;
      }
    }
    if (title.current && ink.current) {
      title.current.position.set(strip.start * unit, -(path.y + strip.height / 2 + strip.labelGap) * unit, 0);
      ink.current.opacity = show * (1 - smoothstep(gather, 0, .42));
      if (marker.current) marker.current.opacity = ink.current.opacity;
      title.current.visible = ink.current.opacity > 0;
    }
  });

  const arrowSize = strip.label * unit * .55;
  const anchor = (strip.start + strip.strip / 2) * unit;
  return (
    <group ref={group}>
      {panes.map((pane, i) => (
        <mesh key={i} ref={mesh => { meshes.current[i] = mesh; }} raycast={() => null} renderOrder={P.RENDER_ORDER}>
          <planeGeometry args={[P.ASPECT + 2 * OPTIC.PAD, 1 + 2 * OPTIC.PAD]} />
          <shaderMaterial uniforms={pane.uniforms} vertexShader={apertureVertex} fragmentShader={apertureFragment}
            transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <group ref={title} visible={false}>
        <Text font={FONTS.karlaLight} anchorX="left" anchorY="top" fontSize={strip.label * unit}
          letterSpacing={CONFIG.professionLabel.LETTER_SPACING} lineHeight={1} renderOrder={P.RENDER_ORDER}>
          {projectsData[choice].title}
          <meshBasicMaterial ref={ink} transparent color={color} depthWrite={false} />
        </Text>
        <mesh position={[(strip.strip * unit - arrowSize / 2), -strip.label * unit / 2, 0]}
          raycast={() => null} renderOrder={P.RENDER_ORDER}>
          <planeGeometry args={[arrowSize, arrowSize]} />
          <meshBasicMaterial ref={marker} map={arrow} color={color} transparent depthWrite={false} />
        </mesh>
        <PortfolioHtml center position={[anchor - strip.start * unit, (strip.height / 2 + strip.labelGap) * unit, 0]}
          style={{ pointerEvents: "none" }}>
          <div ref={controls} className="relative pointer-events-auto"
            style={{ height: strip.height * projectProjection, width: (strip.strip + strip.gap) * projectProjection }}
            onPointerLeave={() => { motion.current.hovered = false; }}>
            {projectsData.map((item, i) => (
              <a key={item.slug} href={item.link} target="_blank" rel="noopener noreferrer"
                data-relay={item.slug} aria-label={item.title}
                className="scene-focus absolute left-0 top-0 h-full origin-left cursor-pointer rounded-xl"
                style={{ width: strip.opened * projectProjection }}
                ref={element => { anchors.current[i] = element; }}
                onPointerMove={event => {
                  if (inputMode !== "fine" || !motion.current.allowed || event.buttons || event.pointerType !== "mouse") return;
                  motion.current.keyboard = false;
                  motion.current.hovered = true;
                  choose(i);
                }}
                onFocus={event => {
                  motion.current.keyboard = event.currentTarget.matches(":focus-visible");
                  choose(i);
                }}
                onKeyDown={event => {
                  const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                  if (!direction) return;
                  event.preventDefault();
                  anchors.current[(i + count + direction) % count]?.focus({ preventScroll: true });
                }}
              />
            ))}
            <a className="absolute left-0 right-0 top-full cursor-pointer"
              tabIndex={-1} aria-hidden="true" target="_blank" rel="noopener noreferrer"
              href={projectsData[choice].link} style={{ height: (strip.labelGap + strip.label * 1.4) * projectProjection }} />
          </div>
        </PortfolioHtml>
      </group>
      <group ref={target}>
        <OpticLink stage={stage} active={active} selection={selection} link={link} from={from} />
      </group>
    </group>
  );
}
