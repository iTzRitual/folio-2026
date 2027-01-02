import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Group, type MeshBasicMaterial } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { featuredRail, railModes } from "@/config/studyRail";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectLink, useProjectPost, useWorkVariant } from "@/context/WorkPreviewContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { useFontsReady } from "@/hooks/useFontsReady";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlScrimCoverY, curlUniforms } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { measureTextWidth } from "@/lib/textMetrics";
import { useProjectScroll } from "../../Projection/useProjectScroll";
import { coastFragment } from "./coastGlass";
import { linkArrow, stepProject } from "./CoastTitles";
import { useRailMedia } from "./useRailMedia";
import { reel } from "./materials";
import { CaptionMirrors, ProjectCaption, useProjectCaptions } from "./ProjectCaption";
import { railFilm } from "./railFilm";
import { positionLink } from "./verticalControls";
import { verticalInk, verticalPath, verticalVertex } from "./verticalPath";

const V = CONFIG.mobile.STUDIO.VERTICAL_RAIL;
const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const { aspect } = railModes[featuredRail.mode];

function createStack() {
  const view = { path: new Float32Array(V.KNOTS * 4), visible: reel.map(() => false), keep: reel.map(() => false) };
  const film = railFilm(view);
  const motion = { active: 0, speed: 0, position: 0, bend: 0, focusX: 0, focusY: 0 };
  return {
    ...view, film, motion,
    select(position: number) {
      motion.position = position;
      motion.active = Math.round(position);
    },
    setVisibility(index: number, visible: boolean, keep: boolean) {
      view.visible[index] = visible;
      view.keep[index] = keep;
    },
    items: reel.map((_, i) => film.items.filter(item => item.i === i)),
  };
}

function Caption({ text, em, ink }: { text: string; em: number; ink: ReturnType<typeof verticalInk> }) {
  const group = useRef<Group>(null);
  const ready = useFontsReady();
  const preview = useWorkVariant();
  const color = useSweptColor(preview === "D" ? "hover" : "textPrimary", group, useCallback((hex: string) => {
    group.current?.traverse(child => {
      if ("material" in child) (child.material as MeshBasicMaterial).color?.set(hex);
    });
  }, []));
  const width = useMemo(() => measureTextWidth(text, 100, tracking, ready) * em / 100, [text, em, ready]);
  const arrow = useMemo(() => linkArrow(width, em), [width, em]);
  return (
    <group ref={group}>
      <Text font={FONTS.karlaLight} anchorX="left" anchorY="middle" fontSize={em}
        frustumCulled={false} raycast={() => null} letterSpacing={tracking}
        glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
        {text}
        <meshBasicMaterial key={em} color={color} transparent depthWrite={false} onBeforeCompile={ink} />
      </Text>
      <mesh raycast={() => null} frustumCulled={false}>
        <shapeGeometry args={[arrow]} />
        <meshBasicMaterial key={em} color={color} transparent depthWrite={false} onBeforeCompile={ink} />
      </mesh>
    </group>
  );
}

export function VerticalRail(props: FeaturedProjectsProps) {
  const { layout, startTrigger, leftX, top } = props;
  const { projectStage: stage, headingFontSize: heading } = layout;
  const { first, step, block, travel } = stage;
  const height = stage.rail!.height;
  const { label: em, span } = stage.rail!.flow!;
  const captions = useProjectCaptions(stage.captions, em, true);
  const width = height * aspect;
  const { pxTo3DWidth: unit, size } = useHeroLayout();
  const { projectIndex, device } = useFolioStudy() ?? {};
  const ribbon = device?.ribbon;
  const [stack] = useState(createStack);
  const post = useProjectPost();
  const { motion, film } = stack;
  const ink = useMemo(() => verticalInk(stack.path, em / height), [stack, em, height]);
  const strips = useRef<Group>(null);
  const links = useRef<HTMLDivElement>(null);
  const mirrors = useRef<HTMLDivElement>(null);
  const lastFold = useRef<number | null>(null);
  const { group, gate, reduced } = useProjectScroll(props, block + travel, undefined, curlScrimCoverY);

  useLayoutEffect(() => { lastFold.current = null; }, [captions]);
  useRailMedia(film);
  useLayoutEffect(() => {
    const lab = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_FOLIO_STUDIES === "1";
    const frame = lab ? window.frameElement : null;
    const shape = () => {
      const curve = frame?.getAttribute("data-ribbon") ?? ribbon;
      stack.path.set(verticalPath(reduced, span / width, curve === "deep"));
      lastFold.current = null;
    };
    shape();
    if (!frame) return;
    const observer = new MutationObserver(shape);
    observer.observe(frame, { attributes: true, attributeFilter: ["data-ribbon"] });
    return () => observer.disconnect();
  }, [reduced, stack, width, span, ribbon]);

  useFrame((_, dt) => {
    const node = strips.current;
    const bar = links.current;
    if (!node) return;
    stack.select(gate.current.position);
    const enabled = gate.current.visible && caseStudyStage.progress < .001;
    if (bar && bar.hasAttribute("data-folded") === enabled) {
      bar.toggleAttribute("data-folded", !enabled);
      lastFold.current = null;
    }
    if (projectIndex && size.width === innerWidth && size.height === innerHeight) {
      projectIndex.publish(enabled ? motion.active : -1);
    }
    if (!gate.current.visible && !post?.active()) {
      if (node.visible) film.stop();
      node.visible = false;
      return;
    }
    node.visible = true;
    const topEdge = (gate.current.origin - curlUniforms.uCurlFoldY.value) / unit;
    const floor = (gate.current.origin - curlUniforms.uCurlBottomY.value) / unit;
    const moved = lastFold.current !== topEdge;
    const extra = curlUniforms.uCurlRadius.value / unit;
    if (bar && bar.dataset.position !== String(motion.active + 1)) bar.dataset.position = String(motion.active + 1);
    for (let i = 0; i < reel.length; i++) {
      const start = first + i * step - height / 2;
      const end = start + height;
      const title = end + em * V.TITLE;
      const show = end > topEdge - extra && start < floor + extra;
      stack.setVisibility(i, show && enabled, end > topEdge - extra - step && start < floor + extra + step);
      node.children[i].visible = title + (captions?.height ?? 0) + extra > topEdge && start < floor + extra;
      if (post) node.children[i].children[stack.items[i].length].visible = post.reader.project !== i || !post.active();
      const link = bar?.children[i] as HTMLAnchorElement | undefined;
      if (link && enabled && moved) {
        const mirror = mirrors.current?.children[i] as HTMLElement | undefined;
        positionLink(link, stack.path, width, start, end, title, topEdge, floor, motion.active === i, mirror, captions, captions?.rows[i].inset);
      }
    }
    if (enabled && bar && (!captions || mirrors.current)) lastFold.current = topEdge;
    film.render(featuredRail.mode, motion, dt, reduced, featuredRail.treatment, false, post);
    for (let i = 0; i < stack.items.length; i++) {
      if (!node.children[i].visible) continue;
      for (let j = 0; j < stack.items[i].length; j++) {
        node.children[i].children[j].visible = stack.visible[i] && !!stack.items[i][j].uniforms.uPoster.value;
      }
    }
  }, -.75);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText section="projects" text={DETAILS_SECTION_HEADINGS.projects} position={[-leftX - width * unit / 2, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={tracking} />
      <group position={[-leftX, 0, 0]}>
        <group ref={strips} visible={false}>
          {reel.map(({ project }, i) => (
            <group key={project.slug} position={[0, -(first + i * step) * unit, 0]} scale={height * unit}>
              {stack.items[i].map(({ uniforms }, index) => (
                <mesh key={index} raycast={() => null} geometry={film.geometry} frustumCulled={false}>
                  <shaderMaterial uniforms={uniforms} vertexShader={verticalVertex} fragmentShader={coastFragment}
                    toneMapped={false} transparent depthWrite={false} />
                </mesh>
              ))}
              <group position={[-aspect / 2, -.5 - em / height * V.TITLE, 0]}>
                <Caption text={project.title} em={em / height} ink={ink} />
                {captions && <ProjectCaption captions={captions} index={i} height={height} ink={ink} motion={motion} />}
              </group>
            </group>
          ))}
        </group>
        {post && <post.Surface group={strips} plates={film.plates} vertical />}
        <PortfolioHtml center>
          <div ref={links} data-project-controls="" data-vertical-rail="" role="group" aria-label={DETAILS_SECTION_HEADINGS.projects}
            data-folded="" className="relative pointer-events-none font-karla font-light text-transparent"
            style={{ width: 0, height: 0, fontSize: em * projectProjection, letterSpacing: tracking + "em" }}>
            {reel.map(({ project }, index) => (
              <a key={project.slug} data-featured-project={project.slug} {...projectLink(post, index, project.link)}
                data-reading-section="projects" data-project-index={index}
                aria-describedby={captions ? "project-caption-" + project.slug : undefined}
                aria-keyshortcuts="ArrowUp ArrowDown" onKeyDown={stepProject}
                className="scene-focus absolute left-0 top-0 pointer-events-auto cursor-pointer whitespace-nowrap"
                style={{ minHeight: V.TOUCH, alignContent: "center", paddingRight: "1.5em", touchAction: "manipulation", color: "transparent" }}>
                <span data-project-strip="" aria-hidden="true" className="absolute left-0 top-1/2 pointer-events-auto"
                  style={{ width: width * projectProjection, height: height * projectProjection, transformOrigin: "0 0" }} />
                {project.title}
              </a>
            ))}
            {captions && <CaptionMirrors ref={mirrors} captions={captions} />}
          </div>
        </PortfolioHtml>
      </group>
    </group>
  );
}
