"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Vector3, type Group } from "three";
import { DetailsText } from "@/components/DetailsScene/DetailsText";
import { useProjectPreviewTextures } from "@/components/DetailsScene/ProjectPreviewOverlay";
import type { FeaturedProjectsProps } from "@/components/ProjectDirections/types";
import { CONFIG, FONTS } from "@/config/constants";
import { CURSORS } from "@/config/studyCursors";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { curlUniforms } from "@/lib/detailsCurl";
import { galleryExposure } from "@/lib/projectGallery";
import { useProjectScroll } from "../../Projection/useProjectScroll";
import { createGesture, cursorLayout } from "./motion";
import { Panel } from "./Panel";
import { Pointer } from "./Pointer";
import { createSurface } from "./surface";

export default function Cursors(props: FeaturedProjectsProps) {
  const { leftX, top, startTrigger, layout } = props;
  const { pxTo3DWidth: unit, viewport } = useHeroLayout();
  const grid = cursorLayout(layout, -2 * leftX / unit);
  const { group, gate, selection, reduced } = useProjectScroll(props, grid.bottom);
  const posters = useProjectPreviewTextures();
  const frames = useRef<Group>(null);
  const point = useRef(new Vector3());
  const controls = useRef({ visible: false, position: 0 });
  const [gesture] = useState(createGesture);
  const [surface] = useState(createSurface);
  useEffect(() => surface.stop, [surface]);

  useFrame((_, delta) => {
    const node = frames.current;
    if (!node || (!gate.current.visible && !node.visible)) return;
    const { active, focused, manualAt } = selection.current;
    const center = node.getWorldPosition(point.current).y;
    const height = grid.height * unit;
    const exposure = galleryExposure(viewport.height / 2 - center - height / 2, height,
      viewport.height / 2 - curlUniforms.uCurlFoldY.value, viewport.height);
    if (!gate.current.visible || active < 0 || !posters[projectsData[active].preview] ||
      exposure <= 0 || (!node.visible && !reduced && !focused && exposure < CURSORS.motion.enter)) {
      if (node.visible) {
        surface.stop();
        gesture.reset();
      }
      node.visible = controls.current.visible = false;
      return;
    }
    const dt = Math.min(delta, CURSORS.motion.frame);
    const scroll = manualAt === null ? gate.current.position : active;
    const time = gesture.update(active, grid, dt, reduced || focused, scroll, exposure);
    surface.paint(gesture, grid, posters, active, time, dt, reduced);
    node.visible = controls.current.visible = true;
  }, -1);

  return (
    <group ref={group} position={[leftX, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[0, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={grid.heading * unit} pixelFontSize={grid.heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      <group ref={frames} visible={false} position={[0, -grid.center * unit, 0]} scale={unit}>
        {projectsData.map(({ slug }, index) => (
          <Panel key={slug} index={index} em={grid.em} gesture={gesture} uniforms={surface.sheets[index]}
            selection={selection} gate={controls} />
        ))}
        {CURSORS.hands.map(({ side }, index) => (
          <Pointer key={side} index={index} gesture={gesture} em={grid.em} />
        ))}
      </group>
    </group>
  );
}
