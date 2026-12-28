import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { CONFIG, FONTS } from "@/config/constants";
import { SEQUENCE } from "@/config/studySequence";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { ProjectTarget } from "../Projection/ProjectTarget";
import type { ProjectionState } from "../Projection/types";
import type { SequenceLayout } from "./layout";

const settings = SEQUENCE.index;

type WordProps = ProjectionState & {
  row: SequenceLayout["rows"][number];
  layout: SequenceLayout;
  startTrigger: boolean;
};

export function IndexWord({ row, layout, startTrigger, selection, gate, reduced }: WordProps) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const group = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const letters = useRef<Group>(null);
  const foot = useRef<Group>(null);
  const shown = useRef(false);
  const amount = useRef(0);
  const ink = useRef<MeshBasicMaterial>(null);
  const hint = useRef<MeshBasicMaterial>(null);
  const dot = useRef<MeshBasicMaterial>(null);
  const mask = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    for (const ref of [ink, hint, dot, mask]) ref.current?.color.set(hex);
  }, []));
  const { item, index, size, offset, caption, title, note, x, y } = row;
  const { em, tracking, horizontal } = layout;
  const line = em * settings.captions;
  const light = FONTS.karlaLight;
  const screen = projectProjection;
  const height = layout.pitch * screen;

  useFrame((_, dt) => {
    if (!gate.current.visible || !ink.current || !hint.current || !letters.current || !dot.current || !foot.current) return;
    const chosen = Number(selection.current.active === index);
    const k = amount.current = reduced || selection.current.focused ? chosen :
      MathUtils.damp(amount.current, chosen, settings.arrival, dt);
    letters.current.visible = shown.current || selection.current.focused || reduced;
    const inactive = ink.current.color.r < .5 ? settings.light : settings.dark;
    ink.current.opacity = MathUtils.lerp(inactive, 1, k);
    hint.current.opacity = row.lite ? MathUtils.lerp(inactive, 1, k) : k;
    dot.current.opacity = k;
    foot.current.position.y = -line * unit * (row.lite ? 1 : .73 + .27 * k);
  });

  const text = {
    font: light, letterSpacing: tracking, glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    anchorX: "left", anchorY: "middle",
  } as const;
  const material = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };
  const lower = {
    position: "absolute", left: offset * screen, top: (line - size * .5) * screen + height / 2,
    fontSize: size * screen, width: caption * screen, whiteSpace: "nowrap",
  } as const;
  return (
    <group ref={group} position={[x * unit, -y * unit, 0]}>
      <group ref={letters} visible={false}>
        <Text {...text} fontSize={em * unit}>{title}<meshBasicMaterial ref={ink} {...material} /></Text>
        <group ref={foot} position={[offset * unit, -line * unit, 0]}>
          <Text {...text} fontSize={size * unit}>{note}<meshBasicMaterial ref={hint} {...material} /></Text>
        </group>
        <mesh position={[-em * settings.inset * unit, 0, 0]}>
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
          {!row.lite && <span style={lower}>{note}</span>}
        </a>
        {"litepaper" in item && (
          <a className="scene-focus flex cursor-pointer items-center" aria-label={title + " " + note.slice(2)}
            style={{ ...lower, transform: "translateY(-50%)", top: height / 2 + line * screen, height: em * 1.31 * screen, color: "transparent" }}
            href={item.litepaper} target="_blank" rel="noopener noreferrer">
            {note}
          </a>
        )}
      </ProjectTarget>
    </group>
  );
}
