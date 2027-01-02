import { useFrame } from "@react-three/fiber";
import { useLenis } from "lenis/react";
import { useLayoutEffect, useRef, useState } from "react";
import { MathUtils, type Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { coastRail, curvedRail, featuredRail, RAIL, type RailMode } from "@/config/studyRail";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { curlScrimCoverY, curlUniforms } from "@/lib/detailsCurl";
import { useProjectScroll } from "../../Projection/useProjectScroll";
import { VerticalRail } from "./VerticalRail";
import { Caption } from "./Caption";
import { CoastTitles } from "./CoastTitles";
import { createCoast } from "@/lib/rail/coast";
import { coastFragment, coastVertex } from "./coastGlass";
import { Gesture } from "./Gesture";
import { arcFragment, arcVertex } from "./arc";
import { railFragment, railVertex } from "./glass";
import { useRailMedia } from "./useRailMedia";
import { reel } from "./materials";
import { railDefines, railFilm } from "./railFilm";
import { createTransport, railExposure, railLayout, railUnfold } from "@/lib/rail/transport";

export default function FeaturedRail(props: FeaturedProjectsProps) {
  if (props.layout.projectStage.rail?.flow) return <VerticalRail {...props} />;
  return <Rail {...props} {...featuredRail} />;
}

export function Rail(props: FeaturedProjectsProps & {
  mode: RailMode; treatment: number; stopped: boolean; straighten?: boolean; rounded?: boolean;
}) {
  const { leftX, top, startTrigger, layout, mode, treatment, stopped, straighten = true, rounded = true } = props;
  const { pxTo3DWidth: unit, viewport, size } = useHeroLayout();
  const { inputMode } = useSceneCapabilities();
  const width = -2 * leftX / unit;
  const grid = railLayout(layout, width, mode);
  const floating = coastRail(mode);
  const vertex = floating ? coastVertex : curvedRail(mode) ? arcVertex : railVertex;
  const fragment = floating ? coastFragment : curvedRail(mode) ? arcFragment : railFragment;
  const pictures = useRef<Group>(null);
  const [fixed] = useState(() => createTransport(reel.length));
  const [coast] = useState(() => createCoast(reel.length, mode === "finite"));
  const motion = floating ? coast.transport : fixed;
  const running = useRef(motion);
  const [film] = useState(railFilm);
  const post = useProjectPost();
  const { step, travel } = layout.projectStage;
  const lenis = useLenis();
  const projectIndex = useFolioStudy()?.projectIndex;
  const previousWidth = useRef(size.width);
  useLayoutEffect(() => {
    const changed = previousWidth.current !== size.width;
    previousWidth.current = size.width;
    const index = projectIndex?.read() ?? -1;
    if (changed && index >= 0) motion.align(index, index);
  }, [projectIndex, size.width, motion]);
  const { group, gate, reduced } = useProjectScroll(props, grid.bottom, (distance, dt, reduced, origin) => {
    const scroll = railExposure(distance, step, travel, mode);
    if (running.current !== motion) {
      motion.align(running.current.active, scroll);
      running.current = motion;
    }
    if (!floating) return motion.update(scroll, dt, reduced);
    const remaining = mode === "finite" && lenis?.isScrolling === "smooth" ? lenis.targetScroll - lenis.animatedScroll : 0;
    const destination = remaining ? railExposure(distance + remaining, step, travel, mode) : scroll;
    if (post?.covered() && motion.active !== post.reader.project) motion.align(post.reader.project, scroll);
    const active = post?.active() ? motion.active : coast.advance(scroll, dt, reduced, distance, stopped, destination);
    if (projectIndex && size.width === innerWidth && size.height === innerHeight) {
      projectIndex.publish(distance >= -1 && distance <= travel + 1 ? active : -1);
    }
    const unfold = reduced ? 1 : railUnfold(distance, grid, layout.usableHeight);
    const folded = (origin - curlUniforms.uCurlFoldY.value) / unit - grid.top;
    const level = mode === "finite" && straighten && !reduced ?
      MathUtils.smoothstep(folded / grid.height, 0, RAIL.coast.levelEnd) : 0;
    film.spine.refresh(grid, size.width, motion, unfold, level, rounded);
    return active;
  }, floating ? curlScrimCoverY : undefined);

  useRailMedia(film);

  useFrame((_, dt) => {
    const node = pictures.current;
    if (!node) return;
    if (!gate.current.visible && !post?.active()) {
      if (node.visible) {
        if (floating) coast.suspend();
        else motion.clear();
        film.stop();
      }
      if (projectIndex && size.width === innerWidth && size.height === innerHeight) projectIndex.publish(-1);
      node.visible = false;
      return;
    }
    node.visible = true;
    film.render(mode, motion, dt, reduced, treatment, grid.compact || inputMode === "coarse", post);
    const cutoff = mode === "fold" ? 2.5 : curvedRail(mode) ? 2.1 : .55 + viewport.width / (2 * grid.step * unit);
    for (let i = 0; i < node.children.length; i++) {
      const { uOffset, uPoster } = film.items[i].uniforms;
      const visible = floating ? film.spine.visible(uOffset.value) : Math.abs(uOffset.value) < cutoff;
      node.children[i].visible = !!uPoster.value && visible;
    }
  }, -.75);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText section="projects" text={DETAILS_SECTION_HEADINGS.projects} position={[0, -grid.inset * unit, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={grid.heading * unit} pixelFontSize={grid.heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      <group position={[-leftX, 0, 0]}>
        <group ref={pictures} position={[0, -(grid.top + grid.height * .5) * unit, 0]} scale={grid.height * unit} visible={false}>
          {film.items.map(({ uniforms }, index) => (
            <mesh key={index} raycast={() => null} geometry={film.geometry} frustumCulled={false}>
              <shaderMaterial key={mode} defines={railDefines[mode]} uniforms={uniforms}
                vertexShader={vertex} fragmentShader={fragment}
                toneMapped={false} transparent depthWrite={false} />
            </mesh>
          ))}
        </group>
        {post && <post.Surface group={pictures} plates={film.plates} />}
        <Gesture gate={gate} grid={grid} motion={motion} spine={floating ? film.spine : undefined}
          coast={floating ? coast : undefined} />
        {floating ? <CoastTitles gate={gate} grid={grid} film={film} coast={coast} /> :
          <Caption gate={gate} grid={grid} motion={motion} reduced={reduced} />}
      </group>
    </group>
  );
}
