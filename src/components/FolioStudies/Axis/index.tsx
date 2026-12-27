"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { MathUtils, MeshPhysicalMaterial, Vector3, type Group, Mesh, type MeshBasicMaterial } from "three";
import { DesktopTitle } from "@/components/HeroText";
import { PortfolioModel } from "@/components/Model";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { AXIS } from "@/config/studyAxis";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor, useTheme } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { compose, type AxisFrame } from "./layout";
import { useTurn } from "./useTurn";

const words = heroContent.subtitle.split(" ");
const lines = [[0, 3], [3, 5], [5, 7], [7, words.length]].map(([a, b]) => words.slice(a, b).join(" "));
const { entry } = AXIS;
type Part = { frame: RefObject<AxisFrame>; right: boolean };

function Rule({ frame, right }: Part) {
  const { pxTo3DHeight, rightX } = useHeroLayout();
  const mesh = useRef<Mesh>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textStacked", mesh, hex => ink.current?.color.set(hex));
  useFrame(() => {
    if (!mesh.current || !ink.current) return;
    const f = frame.current;
    const from = right ? f.rightStart : f.start;
    const to = right ? rightX : f.leftEnd;
    mesh.current.visible = to > from && caseStudyStage.dim < 1;
    mesh.current.position.set((from + to) / 2, f.line, 0);
    mesh.current.scale.x = to - from;
    ink.current.opacity = f.ruleOpacity * (1 - caseStudyStage.dim);
  });
  return (
    <mesh ref={mesh}>
      <planeGeometry args={[1, CONFIG.heroLayout.PROFESSION_LINE_THICKNESS * pxTo3DHeight]} />
      <meshBasicMaterial ref={ink} transparent depthWrite={false} color={color} />
    </mesh>
  );
}

function Line({ frame, right, row, size, reduced }: Part & { row: number; size: number; reduced: boolean }) {
  const { leftX, rightX, pxTo3DWidth } = useHeroLayout();
  const group = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const mirror = useRef<HTMLParagraphElement>(null);
  const advance = useRef(0);
  const role = row === 2;
  const index = Number(right);
  const content = role ? heroContent.professions[index] : lines[2 * index + row];
  const spacing = role ? CONFIG.professionLabel.LETTER_SPACING : CONFIG.subtitle.LETTER_SPACING;
  const color = useSweptColor(role ? "textStacked" : "textSecondary", group, hex => ink.current?.color.set(hex));
  const delay = entry.start + (row + index) * entry.stagger;

  useFrame(() => {
    if (!group.current || !ink.current) return;
    const f = frame.current;
    const appear = MathUtils.smoothstep(f.time, delay, delay + entry.words);
    const offset = reduced ? 0 : size * entry.travel * (1 - appear);
    const x = right ? rightX : role ? MathUtils.lerp(leftX, rightX - advance.current, f.cross) : leftX;
    const y = role ? right ? f.rightY : f.leftY : f.statementY + (.5 + (1 - row) * AXIS.leading) * size;
    group.current.position.set(x, y + (role ? offset : -offset), 0);
    const alpha = role ? 1 : f.statementOpacity;
    const opacity = appear * alpha * (1 - caseStudyStage.dim);
    group.current.visible = opacity > 0;
    ink.current.opacity = opacity;
    if (mirror.current && mirror.current.hidden !== !group.current.visible) mirror.current.hidden = !group.current.visible;
  }, -1);

  return (
    <group ref={group}>
      <Text
        anchorX={right ? "right" : "left"}
        anchorY="middle"
        font={role ? FONTS.karlaLight : FONTS.karlaExtraBold}
        fontSize={size}
        letterSpacing={spacing}
        lineHeight={1}
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}
        onSync={text => { advance.current = text.textRenderInfo.blockBounds[2] - text.textRenderInfo.blockBounds[0]; }}
      >
        {content}
        <meshBasicMaterial ref={ink} opacity={0} transparent depthWrite={false} color={color} />
      </Text>
      <PortfolioHtml>
        <p
          ref={mirror}
          data-axis={role ? "role" : "statement"}
          className="font-karla whitespace-nowrap leading-none text-transparent pointer-events-auto"
          style={{
            transform: right ? "translate(-100%, -50%)" : "translateY(-50%)",
            fontSize: size / pxTo3DWidth,
            letterSpacing: spacing + "em",
            fontWeight: role ? 300 : 800,
          }}
        >{content}</p>
      </PortfolioHtml>
    </group>
  );
}

function shadeGlass(glass: MeshPhysicalMaterial, light: boolean, lift: number, delta: number) {
  const tint = MathUtils.lerp(1, light ? AXIS.glass : AXIS.darkTint, lift);
  const roughness = MathUtils.lerp(CONFIG.model.GLASS.roughness, AXIS.darkRoughness, !light ? lift : 0);
  glass.roughness = MathUtils.damp(glass.roughness, roughness, AXIS.grip.response, delta);
  const ior = MathUtils.lerp(CONFIG.model.GLASS.ior, light ? AXIS.lightIor : AXIS.darkIor, lift);
  glass.color.setScalar(MathUtils.damp(glass.color.r, tint, AXIS.grip.response, delta));
  glass.ior = MathUtils.damp(glass.ior, ior, AXIS.grip.response, delta);
}

function Skull({ turn }: { turn: ReturnType<typeof useTurn> }) {
  const group = useRef<Group>(null);
  const surface = useRef<Mesh>(null);
  const { progressRef } = useHeroTransition();
  const depth = useMemo(() => new Vector3(0, 0, CONFIG.model.DEPTH_Z), []);
  const { theme } = useTheme();
  useLayoutEffect(() => {
    group.current?.traverse(child => {
      if (child instanceof Mesh && child.material instanceof MeshPhysicalMaterial) surface.current = child;
    });
  }, []);

  useFrame(({ viewport, camera }, delta) => {
    if (!group.current) return;
    const lift = 1 - MathUtils.smoothstep(progressRef.current, CONFIG.model.INTERACTION_LOCK_EPSILON, CONFIG.heroAssembly.FADE_END);
    group.current.position.y = lift ? lift * AXIS.elevation * viewport.getCurrentViewport(camera, depth).height : 0;
    const glass = surface.current?.material;
    if (!(glass instanceof MeshPhysicalMaterial)) return;
    shadeGlass(glass, theme === "Light", lift, delta);
  }, -3);

  return (
    <group ref={group}>
      <PortfolioModel isDebug={false} hideOrbit turn={turn.rotation} />
    </group>
  );
}

export default function Axis() {
  const layout = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const reduced = usePrefersReducedMotion();
  const turn = useTurn(reduced, startTrigger);
  const type = useMemo(() => compose(layout), [layout]);
  const initial = useMemo(() => type.at(0, 0, 0, reduced), [type, reduced]);
  const frame = useRef(initial);
  const duration = entry.start + entry.stroke;
  useFrame((_, delta) => {
    const p = progressRef.current;
    const t = !startTrigger ? 0 : reduced || p > 0 ? duration : Math.min(duration, frame.current.time + delta);
    if (frame.current.layout === layout && frame.current.p === p && frame.current.time === t
      && frame.current.pressure === turn.pressure && frame.current.reduced === reduced) return;
    frame.current = type.at(p, t, turn.pressure, reduced);
  }, -2);

  return (
    <>
      <Skull turn={turn} />
      <DesktopTitle ownLabels />
      {[false, true].map(right => (
        <group key={String(right)}>
          <Rule frame={frame} right={right} />
          {[0, 1, 2].map(row => (
            <Line key={row} frame={frame} right={right} row={row} reduced={reduced} size={row === 2 ? type.role : type.statement} />
          ))}
        </group>
      ))}
    </>
  );
}
