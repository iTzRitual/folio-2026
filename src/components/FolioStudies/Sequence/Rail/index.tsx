import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import type { Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { curvedRail, type RailMode } from "@/config/studyRail";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { useProjectScroll } from "../../Projection";
import { Caption } from "./Caption";
import { tideVertex } from "./tide";
import { Gesture } from "./Gesture";
import { arcFragment, arcVertex } from "./arc";
import { railFragment, railVertex } from "./glass";
import { reel } from "./materials";
import { railFilm } from "./railFilm";
import { createTransport, railExposure, railLayout } from "./transport";

export function Rail(props: FeaturedProjectsProps & { mode: RailMode }) {
  const { leftX, top, startTrigger, layout, mode } = props;
  const { pxTo3DWidth: unit, viewport } = useHeroLayout();
  const width = -2 * leftX / unit;
  const grid = railLayout(layout, width, mode);
  const vertex = mode === "tide" ? tideVertex : mode === "arc" ? arcVertex : railVertex;
  const pictures = useRef<Group>(null);
  const [motion] = useState(() => createTransport(reel.length));
  const [film] = useState(() => railFilm(mode));
  const { step, travel } = layout.projectStage;
  const { group, gate, reduced } = useProjectScroll(props, grid.bottom, (distance, dt, reduced) => {
    const scroll = railExposure(distance, step, travel, mode);
    return motion.update(scroll, dt, reduced);
  });

  useEffect(() => film.load(), [film]);

  useFrame((_, dt) => {
    const node = pictures.current;
    if (!node) return;
    if (!gate.current.visible) {
      if (node.visible) {
        motion.clear();
        film.stop();
      }
      node.visible = false;
      return;
    }
    node.visible = true;
    film.render(motion, dt, reduced);
    const cutoff = mode === "fold" ? 2.5 : curvedRail(mode) ? 2.1 : .55 + viewport.width / (2 * grid.step * unit);
    for (let i = 0; i < node.children.length; i++) {
      const { uOffset, uPoster } = film.items[i].uniforms;
      node.children[i].visible = !!uPoster.value && Math.abs(uOffset.value) < cutoff;
    }
  });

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
              <shaderMaterial defines={film.defines} uniforms={uniforms}
                vertexShader={vertex} fragmentShader={curvedRail(mode) ? arcFragment : railFragment}
                toneMapped={false} transparent depthWrite={false} />
            </mesh>
          ))}
        </group>
        <Gesture gate={gate} grid={grid} motion={motion} />
        <Caption gate={gate} grid={grid} motion={motion} reduced={reduced} />
      </group>
    </group>
  );
}
