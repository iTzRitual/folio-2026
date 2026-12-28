import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { MathUtils, type Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { curvedRail, featuredRail, RAIL, type RailMode } from "@/config/studyRail";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { curlScrimCoverY } from "@/lib/detailsCurl";
import { useProjectScroll } from "../../Projection/useProjectScroll";
import { Caption } from "./Caption";
import { CoastTitles } from "./CoastTitles";
import { createCoast } from "./coast";
import { coastFragment, coastVertex } from "./coastGlass";
import { Gesture } from "./Gesture";
import { arcFragment, arcVertex } from "./arc";
import { railFragment, railVertex } from "./glass";
import { reel } from "./materials";
import { railDefines, railFilm } from "./railFilm";
import { createTransport, railExposure, railLayout } from "./transport";

export default function FeaturedRail(props: FeaturedProjectsProps) {
  return <Rail {...props} {...featuredRail} />;
}

export function Rail(props: FeaturedProjectsProps & { mode: RailMode; treatment: number; stopped: boolean }) {
  const { leftX, top, startTrigger, layout, mode, treatment, stopped } = props;
  const { pxTo3DWidth: unit, viewport, size } = useHeroLayout();
  const width = -2 * leftX / unit;
  const grid = railLayout(layout, width, mode);
  const floating = mode === "coast";
  const vertex = floating ? coastVertex : curvedRail(mode) ? arcVertex : railVertex;
  const fragment = floating ? coastFragment : curvedRail(mode) ? arcFragment : railFragment;
  const pictures = useRef<Group>(null);
  const [fixed] = useState(() => createTransport(reel.length));
  const [coast] = useState(() => createCoast(reel.length));
  const motion = floating ? coast.transport : fixed;
  const running = useRef(motion);
  const [film] = useState(railFilm);
  const { step, travel } = layout.projectStage;
  const { group, gate, reduced } = useProjectScroll(props, grid.bottom, (distance, dt, reduced) => {
    const scroll = railExposure(distance, step, travel, mode);
    if (running.current !== motion) {
      motion.align(running.current.active, scroll);
      running.current = motion;
    }
    if (!floating) return motion.update(scroll, dt, reduced);
    const active = coast.advance(scroll, dt, reduced, distance, stopped);
    const unfold = reduced ? 1 : MathUtils.clamp(1 + distance / (grid.height * RAIL.coast.unfold), 0, 1);
    film.spine.refresh(grid, size.width, motion, unfold);
    return active;
  }, floating ? curlScrimCoverY : undefined);

  useEffect(() => film.load(), [film]);

  useFrame((_, dt) => {
    const node = pictures.current;
    if (!node) return;
    if (!gate.current.visible) {
      if (node.visible) {
        if (floating) coast.suspend();
        else motion.clear();
        film.stop();
      }
      node.visible = false;
      return;
    }
    node.visible = true;
    film.render(mode, motion, dt, reduced, treatment);
    const cutoff = mode === "fold" ? 2.5 : curvedRail(mode) ? 2.1 : .55 + viewport.width / (2 * grid.step * unit);
    for (let i = 0; i < node.children.length; i++) {
      const { uOffset, uPoster } = film.items[i].uniforms;
      const visible = floating ? uOffset.value > RAIL.coast.near && uOffset.value < RAIL.coast.far : Math.abs(uOffset.value) < cutoff;
      node.children[i].visible = !!uPoster.value && visible;
    }
  }, -.75);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[0, 0, 0]}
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
        <Gesture gate={gate} grid={grid} motion={motion} spine={floating ? film.spine : undefined}
          coast={floating ? coast : undefined} />
        {floating ? <CoastTitles gate={gate} grid={grid} film={film} coast={coast} /> :
          <Caption gate={gate} grid={grid} motion={motion} reduced={reduced} />}
      </group>
    </group>
  );
}
