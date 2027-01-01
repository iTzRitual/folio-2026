import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { MathUtils, Shape, Vector3, type Group, type Mesh, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { RAIL } from "@/config/studyRail";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectLink, useProjectPost, useWorkVariant } from "@/context/WorkPreviewContext";
import { useFontsReady } from "@/hooks/useFontsReady";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlAngle, curlDropOpacity } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { measureTextWidth } from "@/lib/textMetrics";
import type { ProjectionState } from "../../Projection/types";
import type { Coast } from "@/lib/rail/coast";
import { coastInk } from "./coastGlass";
import { reel } from "./materials";
import { typeRange } from "@/lib/rail/spine";
import { CaptionMirrors, ProjectCaption, useProjectCaptions } from "./ProjectCaption";
import type { RailFilm } from "./railFilm";
import type { RailLayout } from "@/lib/rail/transport";

type Props = Pick<ProjectionState, "gate"> & {
  grid: RailLayout;
  film: RailFilm;
  coast: Coast;
};

const tracking = CONFIG.detailsLayout.LETTER_SPACING;

export function stepProject(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const link = event.currentTarget;
  const vertical = link.parentElement?.hasAttribute("data-vertical-rail");
  const back = event.key === (vertical ? "ArrowUp" : "ArrowLeft");
  if (!back && event.key !== (vertical ? "ArrowDown" : "ArrowRight")) return;
  event.preventDefault();
  const next = back ? link.previousElementSibling : link.nextElementSibling;
  if (next instanceof HTMLAnchorElement) next.focus({ preventScroll: true });
}

export function linkArrow(width: number, em: number) {
  const shape = new Shape();
  const x = width + .67 * em;
  shape.moveTo(x - em * .29, -em * .23);
  for (const [a, b] of [[.183, .243], [-.175, .243], [-.175, .318], [.315, .318],
    [.315, -.172], [.24, -.172], [.24, .187], [-.233, -.287]]) {
    shape.lineTo(x + a * em, b * em);
  }
  shape.closePath();
  return shape;
}

export function CoastTitles({ gate, grid, film, coast }: Props) {
  const { pxTo3DWidth: unit, size } = useHeroLayout();
  const group = useRef<Group>(null);
  const links = useRef<HTMLDivElement>(null);
  const copy = useRef<Group>(null);
  const mirrors = useRef<HTMLDivElement>(null);
  const arrows = useRef<Array<Mesh | null>>([]);
  const point = useRef(new Vector3());
  const preview = useWorkVariant();
  const post = useProjectPost();
  const color = useSweptColor(preview === "D" ? "hover" : "textPrimary", group, useCallback((hex: string) => {
    group.current?.traverse(child => {
      if ("material" in child) (child.material as MeshBasicMaterial).color?.set(hex);
    });
  }, []));
  const { em, height, top } = grid;
  const captions = useProjectCaptions(grid.captions, em);
  const { inputMode } = useSceneCapabilities();
  const touch = grid.compact || inputMode === "coarse";
  const { spine, offsets } = film;
  const pixels = height * projectProjection;
  const emSize = em / height;
  const ready = useFontsReady();
  const [ranges] = useState(() => reel.map(typeRange));
  const widths = useMemo(() => reel.map(({ project }) =>
    measureTextWidth(project.title, em, tracking, ready) / height), [ready, em, height]);
  const shapes = useMemo(() => widths.map(width => linkArrow(width, emSize)), [widths, emSize]);

  useFrame((_, dt) => {
    const bar = links.current;
    const node = group.current;
    if (!node || !bar) return;
    const y = node.getWorldPosition(point.current).y;
    const enabled = gate.current.visible && caseStudyStage.progress < .001 && curlDropOpacity(y) > .6;
    if (bar.hasAttribute("data-folded") === enabled) {
      bar.toggleAttribute("data-folded", !enabled);
      if (!enabled) coast.hold(-1);
    }
    if (!gate.current.visible) return;
    const active = coast.transport.active;
    if (bar.dataset.position !== String(active + 1)) bar.dataset.position = String(active + 1);
    for (let i = 0; i < offsets.length; i++) {
      const item = bar.children[i] as HTMLAnchorElement;
      const width = captions ? Math.max((captions.rows[i].inset + captions.rows[i].width) / height, widths[i] + emSize) : widths[i];
      spine.caption(ranges[i], offsets[i].value, width, emSize, size.width * .5 / pixels, touch, i === active);
      const [at, , scale, alpha] = ranges[i].box;
      const lifted = post?.index === i && post.active();
      if (post) node.children[i].visible = !lifted;
      if (captions && copy.current && mirrors.current) {
        const mirror = mirrors.current.children[i] as HTMLElement;
        const show = alpha > 0 && spine.visible(offsets[i].value);
        copy.current.children[i].visible = show && !lifted;
        if (mirror.hidden === show) mirror.hidden = !show;
        if (show) {
          const span = captions.rows[i].width / height;
          const inset = captions.rows[i].inset / height;
          const start = ranges[i].at(inset);
          const end = ranges[i].at(inset + span);
          const drop = captions.offset / height;
          const x = spine.x(start, 0) * pixels + size.width * .5;
          const lift = spine.label(start, emSize, scale, drop);
          const dx = (spine.x(end, 0) - spine.x(start, 0)) / span;
          const dy = (lift - spine.label(end, emSize, scale, drop)) / span;
          mirror.style.transform = "matrix(" + [dx, dy, 0, spine.inkScale(start, scale), x, -lift * pixels].join(",") + ")";
        }
      }
      const arrow = arrows.current[i];
      if (arrow) {
        const material = arrow.material as MeshBasicMaterial;
        const target = enabled && (coast.inspecting === i || touch) ? 1 : 0;
        material.opacity = MathUtils.damp(material.opacity, target, RAIL.coast.reveal, dt);
        arrow.visible = !lifted && material.opacity > .01;
      }
      if (!enabled) continue;
      const end = ranges[i].at(widths[i]);
      const x = spine.x(at, 0) * pixels + size.width * .5;
      const dx = (spine.x(end, 0) - spine.x(at, 0)) * pixels;
      const lift = spine.label(at, emSize, scale);
      const dy = (lift - spine.label(end, emSize, scale)) * pixels;
      const distance = y + lift * height * unit;
      const visible = alpha > .45 && dx > 1 && x + dx > 0 && x < size.width && !curlAngle(distance) && curlDropOpacity(distance) > .6;
      if (item.hasAttribute("data-folded") === visible) item.toggleAttribute("data-folded", !visible);
      if (item.dataset.active !== String(i === active)) {
        item.dataset.active = String(i === active);
        item.setAttribute("aria-current", String(i === active));
      }
      if (!visible) continue;
      const span = widths[i] * pixels;
      item.style.transform = "matrix(" + [dx / span, dy / span, 0, spine.inkScale(at, scale), x, -lift * pixels].join(",") + ") translateY(-50%)";
    }
  });

  return (
    <group position={[0, -(top + height * .5) * unit, 0]}>
      <group ref={group} scale={height * unit}>
        {reel.map(({ project }, i) => (
          <Text key={project.slug} frustumCulled={false} raycast={() => null}
            font={FONTS.karlaLight} anchorX="left" anchorY="middle" fontSize={emSize}
            letterSpacing={tracking} glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
            {project.title}
            <meshBasicMaterial key={emSize} color={color} transparent depthWrite={false}
              onBeforeCompile={coastInk(spine, ranges[i], emSize)} />
          </Text>
        ))}
        {shapes.map((shape, i) => (
          <mesh key={i} frustumCulled={false} ref={node => { arrows.current[i] = node; }}
            visible={false} raycast={() => null}>
            <shapeGeometry args={[shape]} />
            <meshBasicMaterial key={emSize} color={color} opacity={0} transparent depthWrite={false}
              onBeforeCompile={coastInk(spine, ranges[i], emSize)} />
          </mesh>
        ))}
      </group>
      {captions && (
        <group ref={copy} scale={height * unit}>
          {reel.map(({ project }, i) => (
            <ProjectCaption key={project.slug} captions={captions} index={i} height={height} motion={coast.transport}
              ink={coastInk(spine, ranges[i], emSize)} />
          ))}
        </group>
      )}
      <PortfolioHtml center>
        <div ref={links} role="group" aria-label="Featured Projects" aria-roledescription="carousel" data-folded=""
          data-project-controls="" className="relative pointer-events-none font-karla font-light text-transparent"
          style={{ width: size.width, height: 0, fontSize: em * projectProjection, letterSpacing: tracking + "em", lineHeight: 1.65 }}>
          {reel.map(({ project }, i) => (
            <a key={project.slug} data-featured-project={project.slug} {...projectLink(post, i, project.link)}
              data-reading-section="projects" data-project-index={i}
              aria-describedby={captions ? "project-caption-" + project.slug : undefined}
              aria-keyshortcuts="ArrowLeft ArrowRight"
              onKeyDown={stepProject}
              onPointerMove={event => {
                if (event.pointerType === "mouse") coast.inspect(event.movementX, event.movementY, i, true);
              }}
              onPointerLeave={coast.leave}
              onFocus={event => {
                if (!event.currentTarget.matches(":focus-visible")) return;
                coast.focus(i);
              }}
              onBlur={() => coast.hold(-1)}
              className="scene-focus absolute left-0 top-0 pointer-events-auto cursor-pointer whitespace-nowrap"
              style={{
                width: (widths[i] + emSize) * pixels, minHeight: touch ? 53 : undefined,
                alignContent: "center", touchAction: "manipulation", transformOrigin: "0 0", color: "transparent",
              }}>
              {project.title}
            </a>
          ))}
          {captions && <CaptionMirrors ref={mirrors} captions={captions} />}
        </div>
      </PortfolioHtml>
    </group>
  );
}
