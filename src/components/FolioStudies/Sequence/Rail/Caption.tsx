import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { MathUtils, Vector3, type Group, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { RAIL } from "@/config/studyRail";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { applyCurlShader, curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import type { ProjectionState } from "../../Projection/types";
import { reel } from "./materials";
import { railOffset, type RailLayout, type Transport } from "./transport";

type Props = Pick<ProjectionState, "gate" | "reduced"> & {
  grid: RailLayout;
  motion: Transport;
};

const number = (index: number) => String(index).padStart(2, "0");

export function Caption({ grid, motion, gate, reduced }: Props) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const group = useRef<Group>(null);
  const title = useRef<Group>(null);
  const point = useRef(new Vector3());
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLAnchorElement>(null);
  const status = useRef<HTMLSpanElement>(null);
  const hover = useRef(0);
  const choices = useRef<Array<Group | null>>([]);
  const last = useRef(-1);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    group.current?.traverse(child => {
      if ("material" in child) (child.material as MeshBasicMaterial).color?.set(hex);
    });
  }, []));
  const { film, em, arrow, counter } = grid;
  const scale = projectProjection;
  const tracking = CONFIG.detailsLayout.LETTER_SPACING;
  const letters = {
    font: FONTS.karlaLight, letterSpacing: tracking, glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    anchorY: "middle",
  } as const;
  const material = { color, transparent: true, depthWrite: false, onBeforeCompile: applyCurlShader };
  const button = { width: arrow * scale, height: arrow * scale, cursor: "pointer", flex: "none" };

  useFrame((_, dt) => {
    if (!group.current || !title.current || !bar.current || !label.current || !status.current) return;
    const controls = bar.current;
    const y = group.current.getWorldPosition(point.current).y;
    const enabled = gate.current.visible && caseStudyStage.progress < .001 && curlAngle(y) === 0 && curlDropOpacity(y) > .6;
    if (controls.hidden === enabled) controls.toggleAttribute("hidden", !enabled);
    if (controls.inert === enabled) controls.toggleAttribute("inert", !enabled);
    if (!gate.current.visible) return;
    const { active, position } = motion;
    const offset = reduced ? 0 : railOffset(active, position, reel.length);
    if (active !== last.current) {
      const current = reel[active].project;
      const count = number(active + 1) + " / " + number(reel.length);
      last.current = active;
      for (let i = 0; i < title.current.children.length; i++) title.current.children[i].visible = i === active;
      label.current.href = current.link;
      label.current.textContent = current.title;
      label.current.dataset.featuredProject = current.slug;
      status.current.textContent = count;
      controls.dataset.position = String(active + 1);
    }
    const ink = 1 - .76 * MathUtils.smoothstep(Math.abs(offset), .04, .50);
    const line = title.current.children[active];
    line.position.x = em * unit * offset * 1.52;
    for (const child of line.children) {
      if ("material" in child) (child.material as MeshBasicMaterial).opacity = ink;
    }
    choices.current.forEach((node, i) => {
      if (!node) return;
      const hot = hover.current === (i ? 1 : -1);
      const target = hot && !reduced ? 1.28 : 1;
      node.scale.setScalar(MathUtils.damp(node.scale.y, target, 18, dt));
    });
  });

  return (
    <group ref={group} position={[0, -grid.y * unit, 0]}>
      <group ref={title}>
        {reel.map(({ project }, i) => (
          <group key={i} visible={false}>
            <Text {...letters} fontSize={em * unit} anchorX="left" position={[-film * .5 * unit, 0, 0]}>
              {project.title}<meshBasicMaterial {...material} />
            </Text>
            <Text {...letters} fontSize={em * unit * RAIL.layout.small} anchorX="center" position={[(film * .5 - arrow - counter * .5) * unit, 0, 0]}>
              {number(i + 1) + " / " + number(reel.length)}<meshBasicMaterial {...material} />
            </Text>
          </group>
        ))}
      </group>
      {[-1, 1].map((dir, i) => (
        <group ref={node => { choices.current[i] = node; }} key={dir}
          position={[(film * .5 - arrow * .5 - (1 - i) * (arrow + counter)) * unit, 0, 0]} rotation-z={i ? 0 : Math.PI}>
          <mesh>
            <planeGeometry args={[em * unit * .99, em * unit * .061]} />
            <meshBasicMaterial {...material} />
          </mesh>
          {[-1, 1].map(sign => (
            <mesh key={sign} position={[em * unit * .354, sign * em * unit * .135, 0]} rotation-z={-sign * .77}>
              <planeGeometry args={[em * unit * .415, em * unit * .064]} />
              <meshBasicMaterial {...material} />
            </mesh>
          ))}
        </group>
      ))}
      <PortfolioHtml center>
        <div ref={bar} role="group" aria-label="Featured Projects" aria-roledescription="carousel" hidden
          data-project-controls="" className="relative pointer-events-auto font-karla font-light text-transparent"
          style={{ width: film * scale, height: arrow * scale, fontSize: em * scale, letterSpacing: tracking + "em", lineHeight: 1 }}
          onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            motion.step(event.key === "ArrowLeft" ? -1 : 1);
          }}>
          <div className="flex items-center">
            <a ref={label} data-featured-project="" data-active="true" target="_blank" rel="noopener noreferrer"
              className="scene-focus mr-auto cursor-pointer whitespace-nowrap" style={{ color: "transparent" }} />
            <button type="button" aria-label="Previous project" className="scene-focus" style={button}
              onClick={() => motion.step(-1)} onPointerEnter={() => { hover.current = -1; }} onPointerLeave={() => { hover.current = 0; }} />
            <span ref={status} role="status" aria-atomic="true" className="text-center whitespace-nowrap"
              style={{ width: counter * scale, fontSize: em * scale * RAIL.layout.small }} />
            <button type="button" aria-label="Next project" className="scene-focus" style={button}
              onClick={() => motion.step(1)} onPointerEnter={() => { hover.current = 1; }} onPointerLeave={() => { hover.current = 0; }} />
          </div>
        </div>
      </PortfolioHtml>
    </group>
  );
}
