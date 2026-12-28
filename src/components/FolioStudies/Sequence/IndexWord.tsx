import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef, useState } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { CONFIG, FONTS } from "@/config/constants";
import { SEQUENCE } from "@/config/studySequence";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { ProjectTarget } from "../Projection/ProjectTarget";
import { foldFragment, foldUniforms, foldVertex } from "./fold";
import type { ProjectionState } from "../Projection/types";
import type { SequenceLayout } from "./layout";

const settings = SEQUENCE.index;

type WordProps = ProjectionState & {
  row: SequenceLayout["rows"][number];
  layout: SequenceLayout;
  startTrigger: boolean;
};

function updateFold(string: ReturnType<typeof foldUniforms>, ink: MeshBasicMaterial, level: number, start: boolean, sweep: boolean, dt: number) {
  string.uInk.value.copy(ink.color);
  string.uLevel.value = level;
  if (start) string.uSweep.value = sweep ? 0 : 1;
  string.uSweep.value = Math.min(1, string.uSweep.value + dt / SEQUENCE.match.edge);
}

export function IndexWord({ row, layout, startTrigger, selection, gate, reduced }: WordProps) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const group = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const letters = useRef<Group>(null);
  const shown = useRef(false);
  const amount = useRef(0);
  const [string] = useState(foldUniforms);
  const last = useRef(-1);
  const ink = useRef<MeshBasicMaterial>(null);
  const dot = useRef<MeshBasicMaterial>(null);
  const mask = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    for (const ref of [ink, dot, mask]) ref.current?.color.set(hex);
  }, []));
  const { item, index, title, x, y } = row;
  const { em, tracking, horizontal, folded } = layout;
  const thread = row.hit - row.text - em * 1.65;
  const light = FONTS.karlaLight;
  const screen = projectProjection;
  const height = layout.pitch * screen;

  useFrame((_, dt) => {
    if (!gate.current.visible || !ink.current || !letters.current || !dot.current) return;
    const chosen = Number(selection.current.active === index);
    const k = amount.current = reduced || selection.current.focused ? chosen :
      MathUtils.damp(amount.current, chosen, settings.arrival, dt);
    letters.current.visible = shown.current || selection.current.focused || reduced;
    const inactive = ink.current.color.r < .5 ? settings.light : settings.dark;
    ink.current.opacity = MathUtils.lerp(inactive, 1, k);
    dot.current.opacity = folded ? 0 : k;
    if (folded) {
      const active = selection.current.active;
      const start = active !== last.current;
      updateFold(string, ink.current, k, start, !!chosen && !reduced && !selection.current.focused, dt);
      last.current = active;
    }
  });

  const text = {
    font: light, letterSpacing: tracking, glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    anchorX: "left", anchorY: "middle",
  } as const;
  const material = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };
  return (
    <group ref={group} position={[x * unit, -y * unit, 0]}>
      <group ref={letters} visible={false}>
        <Text {...text} fontSize={em * unit}>{title}<meshBasicMaterial ref={ink} {...material} /></Text>
        {folded && thread > 0 && (
          <mesh position={[(row.text + row.hit) * .5 * unit, 0, 0]} raycast={() => null}>
            <planeGeometry args={[thread * unit, em * 1.3 * unit]} />
            <shaderMaterial uniforms={string} vertexShader={foldVertex} fragmentShader={foldFragment}
              toneMapped={false} transparent depthWrite={false} />
          </mesh>
        )}
        <mesh visible={!folded} position={[-em * settings.inset * unit, 0, 0]}>
          <circleGeometry args={[em * settings.dot * unit * .5, 28]} />
          <meshBasicMaterial ref={dot} {...material} />
        </mesh>
      </group>
      <CurlRevealBlock bounds={{ minX: 0, maxX: row.text * unit, minY: -em * .51 * unit, maxY: em * .51 * unit }}
        color={color} cornerRadius={CONFIG.detailsReveal.BLOCK_RADIUS_PX * unit} direction="leftToRight"
        delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
        duration={CONFIG.detailsLayout.PROJECT_WIPE_DURATION} startTrigger={startTrigger} materialRef={mask}
        onHalfway={() => { shown.current = true; }} />
      <ProjectTarget design={horizontal ? "panorama" : "sequence"} group={group} hit={hit} gate={gate}
        selection={selection} index={index} span={row.hit} horizontal={horizontal}
        className="relative pointer-events-auto font-karla font-light text-transparent"
        style={{ width: row.hit * screen, height, lineHeight: 1, fontSize: em * screen, letterSpacing: tracking + "em" }}>
        <a data-featured-project={item.slug} className="scene-focus absolute inset-0 flex cursor-pointer items-center whitespace-nowrap"
          style={{ color: "transparent" }} href={item.link} target="_blank" rel="noopener noreferrer">
          {title}
        </a>
      </ProjectTarget>
    </group>
  );
}
