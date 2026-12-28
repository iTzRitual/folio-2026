import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef, type RefObject } from "react";
import { MathUtils, Vector3, type Group, type MeshBasicMaterial } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { PROJECTION as P } from "@/config/studyProjection";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectCaptions, projectsData } from "@/data/content";
import { useFontsReady } from "@/hooks/useFontsReady";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { pointAtProject, releaseProjectFocus, type CvSelection } from "@/lib/cvPreview";
import { applyCurlShader, curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { measureTextWidth } from "@/lib/textMetrics";

export interface ProjectionState {
  selection: RefObject<CvSelection>;
  gate: RefObject<{ visible: boolean; position: number }>;
  reduced: boolean;
}

interface RowProps extends ProjectionState {
  index: number;
  pitch: number;
  width: number;
  startTrigger: boolean;
}

function lettering(index: number, width: number, pitch: number, ready: boolean) {
  const title = projectsData[index].title;
  const annotation = projectCaptions[projectsData[index].slug];
  const note = "litepaper" in projectsData[index] ? "+ " + annotation : annotation;
  const label = Math.max(13, width * P.note);
  const extent = (name: string) => measureTextWidth(name, 100, P.tracking, ready) / 100;
  const max = Math.max(...projectsData.map(item => extent(item.title)));
  const em = Math.min(width * P.size, pitch * P.pitch, width * P.column / max);
  const length = extent(title) * em;
  const extra = note ? measureTextWidth(note, label, P.tracking, ready) : 0;
  const column = Math.max(...projectsData.filter(project => projectCaptions[project.slug]).map(project => extent(project.title)));
  const next = column * em + label * P.labelGap;
  return { title, note, em, label, length, next, span: note ? next + extra : length };
}

export function Row({ index, width, pitch, startTrigger, selection, gate, reduced }: RowProps) {
  const item = projectsData[index];
  const { pxTo3DWidth: unit } = useHeroLayout();
  const ready = useFontsReady();
  const { title, note, em, length, next, label, span } = useMemo(
    () => lettering(index, width, pitch, ready), [index, width, pitch, ready],
  );
  const group = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const copy = useRef<Group>(null);
  const titleInk = useRef<MeshBasicMaterial>(null);
  const labelInk = useRef<MeshBasicMaterial>(null);
  const beam = useRef<MeshBasicMaterial>(null);
  const rule = useRef<Group>(null);
  const mask = useRef<MeshBasicMaterial>(null);
  const point = useRef(new Vector3());
  const shown = useRef(false);
  const focus = useRef(0);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    titleInk.current?.color.set(hex);
    labelInk.current?.color.set(hex);
    beam.current?.color.set(hex);
    mask.current?.color.set(hex);
  }, []));

  useFrame((_, dt) => {
    const row = group.current;
    const link = hit.current;
    if (!row || !link) return;
    const y = row.getWorldPosition(point.current).y;
    const enabled = gate.current.visible && caseStudyStage.progress < .001 && curlAngle(y) === 0 && curlDropOpacity(y) > .6;
    if (link.hidden === enabled) link.hidden = !enabled;
    if (link.inert === enabled) link.inert = !enabled;
    const active = selection.current.active === index;
    const anchor = link.firstElementChild as HTMLAnchorElement;
    if (anchor.dataset.active !== String(active)) anchor.dataset.active = String(active);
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
    letterSpacing: P.tracking,
    glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    anchorX: "left",
    anchorY: "middle",
  } as const;
  const ink = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };
  const measure = span * projectProjection;
  const dim = "litepaper" in item;
  const choose = (keyboard: boolean) => {
    if (!gate.current.visible) return;
    pointAtProject(selection.current, index, keyboard);
  };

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
      <PortfolioHtml center position={[span * unit / 2, 0, 0]}>
        <div ref={hit} hidden className="flex pointer-events-auto font-karla font-light text-transparent"
          style={{ width: measure, height: pitch * projectProjection, fontSize: em * projectProjection, letterSpacing: `${P.tracking}em` }}
          onPointerMove={event => {
            if (event.pointerType === "mouse" && !selection.current.focused) choose(false);
          }}
          onFocus={event => { if (event.target.matches(":focus-visible")) choose(true); }}
          onBlur={() => releaseProjectFocus(selection.current)}
          onKeyDown={event => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            const target = projectsData[index + (event.key === "ArrowUp" ? -1 : 1)];
            if (!target) return;
            const anchor = document.querySelector<HTMLAnchorElement>(`[data-featured-project="${target.slug}"]`);
            if (!anchor?.getClientRects().length) return;
            event.preventDefault();
            anchor.focus({ preventScroll: true });
          }}>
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
        </div>
      </PortfolioHtml>
    </group>
  );
}
