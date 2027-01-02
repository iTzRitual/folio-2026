"use client";

import { useFrame } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useRef } from "react";
import { useLenis } from "lenis/react";
import { MathUtils, type Group } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useProjectPost, useWorkPreview } from "@/context/WorkPreviewContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useProjectHoverActions } from "@/context/ProjectHoverContext";
import { projectsData } from "@/data/content";
import { DETAILS_SECTION_HEADINGS } from "@/data/detailsContent";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { curlUniforms } from "@/lib/detailsCurl";
import { cvLead } from "@/lib/cvPreview";
import { readingTarget } from "@/lib/readingPosition";
import { projectScroll } from "@/lib/projectScroll";
import { galleryExposure, projectProjection } from "@/lib/projectGallery";
import { scrollTimeline } from "@/lib/scrollLoop";
import { PortfolioHtml } from "../PortfolioHtml";
import type { FeaturedProjectsProps, StageDriver } from "../ProjectDirections/types";
import { DetailsText } from "./DetailsText";
import { ProjectRow } from "./ProjectRow";

const GalleryLab = lazy(() => import("../ProjectDirections/GalleryLab"));

const CvProjects = lazy(() => import("../ProjectDirections/CvProjects"));

export function FeaturedProjects(props: FeaturedProjectsProps) {
  const { direction, ready, layout } = props;
  const { size } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const lenis = useLenis();
  const visited = useRef(false);
  const preview = !!useWorkPreview();
  const post = useProjectPost();
  const { Projects, projectAnchor, device } = useFolioStudy() ?? {};
  const previousTravel = useRef(layout.projectStage.travel);

  useEffect(() => {
    const previous = previousTravel.current;
    const travel = layout.projectStage.travel;
    previousTravel.current = travel;
    if (device || !projectAnchor || !ready || previous === travel) return;
    const start = scrollTimeline(size.height, 0, false).transition + layout.sections.projects.headingY;
    const offset = window.scrollY - start;
    if (offset <= travel || offset > previous + size.height * .5) return;
    if (lenis) lenis.scrollTo(start + travel, { immediate: true });
    else window.scrollTo(0, start + travel);
  }, [projectAnchor, ready, layout, lenis, size.height, device]);

  useEffect(() => {
    if (location.pathname === "/" && !preview) return;
    const landing = post && (location.pathname === post.href ||
      (location.hash === "#projects" && history.state?.returnToProject === projectsData[post.index].slug));
    if ((!direction && !projectAnchor) || visited.current || (!preview && !landing && location.hash !== "#projects")) return;
    if (!ready || (!lenis && !reduced)) return;
    const frame = requestAnimationFrame(() => {
      visited.current = true;
      if (window.scrollY > 0) return;
      const lead = direction === "cv" ? cvLead(layout.projectStage, size.height) : 0;
      const target = post && (preview || landing) ? readingTarget({ ...size, layout }, "projects", 0, post.index)
        : scrollTimeline(size.height, 0, false).transition + layout.sections.projects.headingY - lead;
      if (lenis) lenis.scrollTo(target, { immediate: true });
      else window.scrollTo(0, target);
    });
    return () => cancelAnimationFrame(frame);
  }, [projectAnchor, preview, direction, layout, lenis, ready, reduced, size, post]);

  if (Projects && !direction && (!layout.projectStage.compact || layout.projectStage.rail)) {
    return <Suspense fallback={null}><Projects {...props} /></Suspense>;
  }

  return direction === "cv" ? (
    <Suspense fallback={null}><CvProjects {...props} /></Suspense>
  ) : <ProjectStage {...props} />;
}

function ProjectStage({ layout, leftX, top, startTrigger, direction }: FeaturedProjectsProps) {
  const { viewport, size, pxTo3DWidth: unit } = useHeroLayout();
  const { detailsScrollRef, progressRef, revealProgressRef } = useHeroTransition();
  const { reelRef, selectProject, resetHoveredPreview } = useProjectHoverActions();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const rows = useRef<(Group | null)[]>([]);
  const previous = useRef(-1);
  const driverRef = useRef<StageDriver | null>(null);
  const alternate = direction === "b" || direction === "c";
  const height = layout.projectStage.block * projectProjection;
  const { projectStage: stage, projectLineHeight: pitch, headingFontSize: heading } = layout;
  const last = projectsData.length - 1;

  useEffect(() => resetHoveredPreview, [resetHoveredPreview]);

  useEffect(() => {
    if (alternate) return;
    const clear = () => selectProject("pointer", -1);
    const move = (event: PointerEvent) => {
      const cursor = reelRef.current;
      if (!cursor.manual || event.pointerType !== "mouse") return;
      if (event.target instanceof Element && event.target.closest("[data-project-film]")) return;
      const margin = CONFIG.projectFlight.HOVER_MARGIN_PX;
      const y = (viewport.height / 2 - cursor.y) / unit - stage.previewTop;
      const x = (viewport.width / 2 + leftX) / unit;
      if (event.clientY < y - margin || event.clientY > y + stage.block + margin ||
        event.clientX < x - margin || event.clientX > viewport.width / unit - x + margin) clear();
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", clear);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", clear);
    };
  }, [alternate, leftX, reelRef, selectProject, stage, unit, viewport]);

  useFrame((_, dt) => {
    if (!group.current) return;
    const distance = detailsScrollRef.current - layout.sections.projects.headingY;
    const { offset, index, progress } = projectScroll(distance, stage, pitch, last, previous.current);
    const origin = viewport.height / 2 - (stage.topInset - distance + offset) * unit;
    group.current.position.y = top - offset * unit;
    const cursor = reelRef.current;
    cursor.width = stage.previewWidth * unit;
    cursor.x = leftX + stage.previewX * unit;
    cursor.y = origin - stage.previewTop * unit;
    cursor.progress = progress;

    const active = startTrigger && progressRef.current >= .99 && revealProgressRef.current <= .001 &&
      origin > -viewport.height / 2 && origin - stage.block * unit < curlUniforms.uCurlFoldY.value;
    previous.current = active ? index : -1;
    if (alternate) {
      const px = projectProjection / unit;
      const y = size.height / 2 - origin * px;
      const fold = size.height / 2 - curlUniforms.uCurlFoldY.value * px;
      driverRef.current?.({
        top: y, fold, index: previous.current, progress, dt,
        visible: active ? galleryExposure(y, height, fold, size.height) : 0,
        exit: MathUtils.clamp((distance - offset) / stage.block, 0, 1),
      });
      return;
    }
    selectProject("scroll", previous.current);

    const start = MathUtils.clamp((reduced ? index : progress) - Math.floor((stage.rows - 1) / 2),
      0, last + 1 - stage.rows);
    const shift = Math.floor(start) + MathUtils.smootherstep(start % 1, .16, .84);
    rows.current.forEach((row, i) => {
      if (!row) return;
      const slot = i - shift;
      const presence = MathUtils.smoothstep(Math.min(slot + 1, stage.rows - slot), .3, 1);
      row.visible = presence > .05;
      row.position.y = row.visible ? -(stage.first + pitch * slot) * unit : -1000;
      row.scale.y = presence;
    });
  }, -2);

  if (alternate) {
    return (
      <group ref={group} position={[0, top, 0]}>
        <PortfolioHtml center position={[0, -stage.block * unit / 2, 0]} style={{ pointerEvents: "none" }}>
          <Suspense fallback={null}>
            <GalleryLab direction={direction} width={-2 * leftX * projectProjection / unit}
              height={height} reduced={reduced} driverRef={driverRef} />
          </Suspense>
        </PortfolioHtml>
      </group>
    );
  }

  return (
    <group ref={group} position={[0, top, 0]}>
      <DetailsText text={DETAILS_SECTION_HEADINGS.projects} position={[leftX, 0, 0]}
        anchorX="left" anchorY="top" calculatedFontSize={heading * unit} pixelFontSize={heading}
        font={FONTS.karlaLight} fontWeightClass="font-light" role="textPrimary" startTrigger={startTrigger}
        delay={CONFIG.detailsTimings.HEADING_DELAY} letterSpacing={CONFIG.detailsLayout.LETTER_SPACING} />
      {projectsData.map((item, index) => (
        <group key={item.slug} ref={node => { rows.current[index] = node; }}
          position={[leftX, -(stage.first + index * pitch) * unit, 0]}>
          <ProjectRow index={index} stage={stage} pitch={pitch} startTrigger={startTrigger} signal={direction === "a"} />
        </group>
      ))}
    </group>
  );
}
