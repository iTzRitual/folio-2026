import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { CONFIG, FONTS } from "@/config/constants";
import { PROJECTION as P } from "@/config/studyProjection";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectCaptions, projectsData } from "@/data/content";
import { useFontsReady } from "@/hooks/useFontsReady";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { measureTextWidth } from "@/lib/textMetrics";
import { ProjectTarget } from "./ProjectTarget";
import type { ProjectionState } from "./types";
import type { SectionRow } from "./spacing";

interface RowProps extends ProjectionState {
  body?: SectionRow;
  index: number;
  pitch: number;
  width: number;
  startTrigger: boolean;
}

function lettering(index: number, width: number, pitch: number, ready: boolean, body?: SectionRow) {
  const title = projectsData[index].title;
  const annotation = projectCaptions[projectsData[index].slug];
  const note = "litepaper" in projectsData[index] ? "+ " + annotation : annotation;
  const label = body?.note ?? Math.max(13, width * P.note);
  const tracking = body ? CONFIG.detailsLayout.LETTER_SPACING : P.tracking;
  const extent = (name: string) => measureTextWidth(name, 100, tracking, ready) / 100;
  const max = Math.max(...projectsData.map(item => extent(item.title)));
  const em = body?.em ?? Math.min(width * P.size, pitch * P.pitch, width * P.column / max);
  const length = extent(title) * em;
  const extra = note ? measureTextWidth(note, label, tracking, ready) : 0;
  const column = Math.max(...projectsData.filter(project => projectCaptions[project.slug]).map(project => extent(project.title)));
  const next = body ? length + label : column * em + label * P.labelGap;
  return { title, note, em, label, length, next, span: note ? next + extra : length, tracking };
}

export function Row({ index, width, pitch, startTrigger, selection, gate, reduced, body }: RowProps) {
  const item = projectsData[index];
  const { pxTo3DWidth: unit } = useHeroLayout();
  const ready = useFontsReady();
  const { title, note, em, length, next, label, span, tracking } = useMemo(
    () => lettering(index, width, pitch, ready, body), [index, width, pitch, ready, body],
  );
  const group = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const copy = useRef<Group>(null);
  const titleInk = useRef<MeshBasicMaterial>(null);
  const labelInk = useRef<MeshBasicMaterial>(null);
  const beam = useRef<MeshBasicMaterial>(null);
  const rule = useRef<Group>(null);
  const mask = useRef<MeshBasicMaterial>(null);
  const shown = useRef(false);
  const focus = useRef(0);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    titleInk.current?.color.set(hex);
    labelInk.current?.color.set(hex);
    beam.current?.color.set(hex);
    mask.current?.color.set(hex);
  }, []));

  useFrame((_, dt) => {
    const active = selection.current.active === index;
    if (!gate.current.visible) return;
    const value = focus.current = reduced || selection.current.focused ? Number(active) :
      MathUtils.damp(focus.current, Number(active), P.focus, dt);
    const light = titleInk.current && titleInk.current.color.r < .5;
    if (titleInk.current) titleInk.current.opacity = MathUtils.lerp(light ? P.inactive.light : P.inactive.dark, 1, value);
    if (labelInk.current) labelInk.current.opacity = MathUtils.lerp(light ? .88 : .73, 1, value);
    if (beam.current) beam.current.opacity = value;
    if (rule.current) rule.current.scale.x = 1 - (1 - value) ** 2;
    if (copy.current) copy.current.visible = shown.current || selection.current.focused;
  });

  const text = {
    font: FONTS.karlaLight,
    letterSpacing: tracking,
    glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    anchorX: "left",
    anchorY: "middle",
  } as const;
  const ink = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };
  const measure = span * projectProjection;
  const dim = "litepaper" in item;

  return (
    <group ref={group}>
      <group ref={copy} visible={false}>
        <Text {...text} fontSize={em * unit}>
          {title}
          <meshBasicMaterial ref={titleInk} {...ink} />
        </Text>
        {note && (
          <Text {...text} position={[next * unit, em * unit * .028, 0]} fontSize={label * unit}>
            {note}
            <meshBasicMaterial ref={labelInk} {...ink} />
          </Text>
        )}
        <group ref={rule} position={[0, -em * .602 * unit, 0]}>
          <mesh position={[length * unit / 2, 0, 0]}>
            <planeGeometry args={[length * unit, Math.max(1.25, em * .034) * unit]} />
            <meshBasicMaterial ref={beam} {...ink} />
          </mesh>
        </group>
      </group>
      <CurlRevealBlock bounds={{ minX: 0, maxX: span * unit, minY: -em * unit * .51, maxY: em * unit * .51 }}
        color={color} cornerRadius={CONFIG.detailsReveal.BLOCK_RADIUS_PX * unit} direction="leftToRight"
        delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
        duration={CONFIG.detailsLayout.PROJECT_WIPE_DURATION} startTrigger={startTrigger}
        materialRef={mask} onHalfway={() => { shown.current = true; }} />
      <ProjectTarget group={group} hit={hit} gate={gate} selection={selection} index={index} span={span}
        className="flex pointer-events-auto font-karla font-light text-transparent"
        style={{ width: measure, height: pitch * projectProjection, fontSize: em * projectProjection, letterSpacing: `${tracking}em` }}>
        <a data-featured-project={item.slug} className="scene-focus flex flex-1 items-center cursor-pointer whitespace-nowrap"
          style={{ color: "transparent" }} href={item.link} target="_blank" rel="noopener noreferrer">
          {title}
          {note && !dim && <span style={{ fontSize: label, marginLeft: next - length }}>{note}</span>}
        </a>
        {dim && (
          <a className="scene-focus flex items-center justify-center cursor-pointer whitespace-nowrap"
            style={{ width: (span - next + label) * projectProjection, fontSize: label, color: "transparent" }}
            aria-label={`${title} ${projectCaptions[item.slug]}`} href={item.litepaper} target="_blank" rel="noopener noreferrer">
            {note}
          </a>
        )}
      </ProjectTarget>
    </group>
  );
}
