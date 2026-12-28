import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { CONFIG, FONTS } from "@/config/constants";
import { CORNER } from "@/config/studyCorner";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { ProjectTarget } from "../../Projection/ProjectTarget";
import type { ProjectionState } from "../../Projection/types";
import type { CornerLayout } from "./layout";
import { resumeScroll, type Turn } from "./turn";

const L = CORNER.index;
const tracking = CONFIG.detailsLayout.LETTER_SPACING;

interface Props extends ProjectionState {
  plan: CornerLayout;
  row: CornerLayout["rows"][number];
  startTrigger: boolean;
  turn: Turn;
}

export function Name({ row, plan, gate, selection, reduced, startTrigger, turn }: Props) {
  const { item, index, length, y } = row;
  const { em, pitch, lane, left, bottom, height } = plan;
  const { pxTo3DWidth: unit } = useHeroLayout();
  const group = useRef<Group>(null);
  const copy = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLSpanElement>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const mask = useRef<MeshBasicMaterial>(null);
  const shown = useRef(false);
  const weight = useRef(0);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    ink.current?.color.set(hex);
    mask.current?.color.set(hex);
  }, []));
  const end = lane - L.reach * em;
  const rowHeight = (bottom * .5 - y) / height;

  useFrame((_, dt) => {
    if (!gate.current.visible || !copy.current || !ink.current) return;
    const state = selection.current;
    const active = Number(state.active === index);
    const k = weight.current = reduced || state.focused ? active : MathUtils.damp(weight.current, active, L.speed, dt);
    const wave = Math.sin(Math.PI * turn.phase);
    const twist = wave * CORNER.film.twist * rowHeight;
    const fold = wave * Math.sin(Math.PI * turn.phase + twist * 2);
    const x = end + em * (L.reach * MathUtils.smoothstep(k, 0, 1) - fold * L.recoil);
    copy.current.visible = shown.current || state.focused || reduced;
    if (mirror.current && copy.current.position.x !== x * unit) {
      mirror.current.style.transform = "translateX(" + (x - lane) * projectProjection + "px) scaleX(" + (1 - fold * L.compress) + ")";
    }
    copy.current.position.x = x * unit;
    copy.current.scale.x = 1 - fold * L.compress;
    ink.current.opacity = MathUtils.lerp(ink.current.color.r < .5 ? L.light : L.dark, 1, k);
  });

  const release = () => resumeScroll(selection.current, index);

  return (
    <group ref={group} position={[left * unit, -y * unit, 0]}>
      <group ref={copy} visible={false}>
        <Text font={FONTS.karlaLight} anchorX="right" anchorY="middle" fontSize={em * unit}
          letterSpacing={tracking} glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
          {item.title}
          <meshBasicMaterial ref={ink} color={color} transparent depthWrite={false} onBeforeCompile={applyCurlShader} />
        </Text>
      </group>
      <CurlRevealBlock bounds={{ minX: (end - length) * unit, maxX: end * unit, minY: -em * .51 * unit, maxY: em * .51 * unit }}
        color={color} cornerRadius={CONFIG.detailsReveal.BLOCK_RADIUS_PX * unit} direction="leftToRight"
        delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
        duration={CONFIG.detailsLayout.PROJECT_WIPE_DURATION} startTrigger={startTrigger} materialRef={mask}
        onHalfway={() => { shown.current = true; }} />
      <ProjectTarget design="corner" group={group} hit={hit} gate={gate} selection={selection} index={index} span={lane}
        className="pointer-events-auto font-karla font-light text-transparent"
        style={{ width: lane * projectProjection, height: pitch * projectProjection,
          fontSize: em * projectProjection, letterSpacing: tracking + "em" }}>
        <a data-featured-project={item.slug} className="scene-focus flex h-full items-center justify-end cursor-pointer whitespace-nowrap"
          style={{ color: "transparent" }} href={item.link} target="_blank" rel="noopener noreferrer"
          onPointerLeave={() => { if (!selection.current.focused) release(); }}
          onBlur={release} onKeyDown={event => { if (event.key === "Escape") event.currentTarget.blur(); }}>
          <span ref={mirror} className="origin-right">{item.title}</span>
        </a>
      </ProjectTarget>
    </group>
  );
}
