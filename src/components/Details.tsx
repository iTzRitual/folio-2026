"use client";

import { previewPacing, projectDirection } from "@/lib/projectGallery";
import { mobileComposition } from "@/lib/mobileComposition";
import { FeaturedProjects } from "./DetailsScene/FeaturedProjects";
import { ProjectPreviewOverlay } from "./DetailsScene/ProjectPreviewOverlay";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useDebugSettings } from "@/context/DebugSettingsContext";
import { Group, MathUtils } from "three";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import {
  DetailsSection,
  type DetailsSectionItem,
} from "./DetailsScene/DetailsSection";
import { BioSection } from "./DetailsScene/BioSection";
import {
  achievementsData,
  DEFAULT_BIO_VARIANT,
  type BioVariant,
} from "@/data/content";
import {
  headingBlockHeight,
  calculateDetailsLayout,
  desktopSheetTop,
  detailsEntryOffset,
} from "@/lib/detailsLayout";
import {
  DETAILS_SECTION_HEADINGS,
  DETAILS_SECTION_KEYS,
  type DetailsSectionKey,
} from "@/data/detailsContent";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { applyCurlSettings, curlUniforms } from "@/lib/detailsCurl";
import { CONFIG } from "../config/constants";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";

export function Details({
  bioVariant = DEFAULT_BIO_VARIANT,
}: {
  bioVariant?: BioVariant;
}) {
  const {
    size,
    viewport,
    marginY,
    leftX: heroLeft,
    rightX: heroRight,
    pxTo3DWidth,
    pxTo3DHeight,
    titleSettledBottomY,
  } = useHeroLayout();

  const prefersReducedMotion = usePrefersReducedMotion();
  const { inputMode } = useSceneCapabilities();
  const debug = useDebugSettings();
  const anchorCfg = debug.modelAnchor;
  const {
    foldOffsetMult,
    bottomOffsetMult,
    radiusMult,
    maxAngle,
    fadeAngleStart,
    fadeAngleEnd,
  } = debug.curl;

  const { startTrigger } = useAnimationContext();
  const { progressRef, detailsScrollRef, modelAnchorRef } = useHeroTransition();
  const fontsReady = useFontsReady();
  const rootGroupRef = useRef<Group>(null);
  const lastPointerSyncY = useRef(Number.NEGATIVE_INFINITY);

  const [revealed, setRevealed] = useState<
    Partial<Record<DetailsSectionKey, boolean>>
  >({});
  const revealedRef = useRef<
    Partial<Record<DetailsSectionKey, boolean>>
  >({});
  const experienceHeadingRef = useRef<Group>(null);
  const projectsHeadingRef = useRef<Group>(null);
  const achievementsHeadingRef = useRef<Group>(null);
  const educationHeadingRef = useRef<Group>(null);
  const coursesHeadingRef = useRef<Group>(null);
  const bioRef = useRef<Group>(null);
  const [search] = useState(() => typeof window !== "undefined" ? window.location.search : "");
  const study = useFolioStudy();
  const device = study?.device;
  const mobile = mobileComposition(size.width, size.height, device);
  const direction = mobile.compact ? null : projectDirection(search);
  const editedPacing = previewPacing(search);
  const projectStops = study?.projectStops;
  const portrait = prefersReducedMotion ? undefined : study?.portrait;
  const preface = study?.composition?.preface;
  const Lead = preface?.View;
  const layout = useMemo(
    () =>
      calculateDetailsLayout({
        viewportWidth: size.width,
        viewportHeight: size.height,
        preface: preface?.measure,
        portrait,
        editedPacing,
        cvProjects: direction === "cv",
        projectStops,
        device,
        bioVariant,
        fontsReady,
      }),
    [size.width, size.height, bioVariant, fontsReady, editedPacing, direction, portrait, preface, projectStops, device],
  );

  const headingSize = layout.headingFontSize * pxTo3DWidth;
  const bodySize = layout.bodyFontSize * pxTo3DWidth;
  const bodyLineHeight = layout.bodyLineHeight * pxTo3DHeight;

  const sectionTravel =
    viewport.height * CONFIG.detailsLayout.SECTION_TRAVEL_MULT;
  const targetBaseY = viewport.height * CONFIG.detailsLayout.TARGET_BASE_Y_MULT;
  const quietCopy = !!direction && editedPacing && !prefersReducedMotion;
  const sectionTop = mobile.compact
    ? viewport.height / 2 - mobile.sheetTop * pxTo3DHeight - targetBaseY
    : desktopSheetTop(viewport.height, marginY, mobile.tablet);

  const sectionY = (key: DetailsSectionKey) => {
    const offsets = layout.sections[key];
    return {
      headingY: sectionTop - offsets.headingY * pxTo3DHeight,
      bodyY: sectionTop - offsets.bodyY * pxTo3DHeight,
    };
  };

  const contentRestY = targetBaseY + sectionTop;

  useLayoutEffect(() => {
    applyCurlSettings(viewport.height, titleSettledBottomY, contentRestY, {
      foldOffsetMult,
      bottomOffsetMult,
      radiusMult,
      maxAngle,
      fadeAngleStart,
      fadeAngleEnd,
      bend: prefersReducedMotion ? 0 : 1,
    });
  }, [
    viewport.height,
    titleSettledBottomY,
    contentRestY,
    foldOffsetMult,
    bottomOffsetMult,
    radiusMult,
    maxAngle,
    fadeAngleStart,
    fadeAngleEnd,
    prefersReducedMotion,
  ]);

  const leftX = heroLeft - layout.sideOutset * pxTo3DWidth;
  const rightX = heroRight + layout.sideOutset * pxTo3DWidth;
  const experienceInset = useMemo(
    () => mobile.compact ? 0 : study?.experienceInset?.(layout, fontsReady) ?? 0,
    [study, layout, fontsReady, mobile.compact],
  );
  const bodyColumnX = leftX + layout.bodyColumnOffset * pxTo3DWidth;
  const rightTitleX = rightX - layout.skillsInset * pxTo3DWidth;

  useFrame((state) => {
    const baseY = targetBaseY - detailsEntryOffset(viewport.height, progressRef.current);
    const groupY = baseY + detailsScrollRef.current * pxTo3DHeight;

    if (rootGroupRef.current) {
      rootGroupRef.current.position.y = groupY;
    }

    // A row sliding under a stationary cursor fires no pointer event of its
    // own, so the hover would stay on whichever row happened to be there when
    // the scroll started. Re-running the intersection is what R3F offers for
    // exactly this; it is a no-op until the pointer has been seen once.
    if (
      inputMode === "fine" &&
      Math.abs(groupY - lastPointerSyncY.current) >
      pxTo3DHeight * CONFIG.detailsLayout.POINTER_SYNC_PX
    ) {
      lastPointerSyncY.current = groupY;
      state.events.update?.();
    }

    const foldY = curlUniforms.uCurlFoldY.value;
    const bioLift = layout.portrait && portrait ? portrait.copyLead(
      layout,
      size.height,
      (viewport.height / 2 - groupY - sectionTop) / pxTo3DHeight + layout.sections.bio.headingY,
      (viewport.height / 2 - foldY) / pxTo3DHeight,
    ) * pxTo3DHeight : 0;
    if (bioRef.current) bioRef.current.position.y = bioLift;

    const stickHeading = (
      headingGroup: Group | null,
      key: DetailsSectionKey,
    ) => {
      if (!headingGroup) return;
      if (mobile.compact) {
        headingGroup.position.y = 0;
        return;
      }

      const headingHeight =
        headingBlockHeight(
          DETAILS_SECTION_HEADINGS[key],
          layout.headingFontSize,
        ) * pxTo3DHeight;
      const offsets = layout.sections[key];
      const naturalY = groupY + sectionTop - offsets.headingY * pxTo3DHeight;
      const sectionBottomY =
        groupY + sectionTop - offsets.bottomY * pxTo3DHeight;

      const belowFold = Math.min(
        Math.max(foldY - naturalY, 0),
        foldY - sectionBottomY - headingHeight,
      );

      headingGroup.position.y = foldY - belowFold - naturalY;
    };

    stickHeading(experienceHeadingRef.current, "experience");
    stickHeading(projectsHeadingRef.current, "projects");
    stickHeading(achievementsHeadingRef.current, "achievements");
    stickHeading(educationHeadingRef.current, "education");
    stickHeading(coursesHeadingRef.current, "courses");
    const gapY =
      (groupY + sectionTop - layout.modelAnchorY * pxTo3DHeight) /
      viewport.height;

    const fadeEnd =
      titleSettledBottomY / viewport.height - anchorCfg.foldFadeClearance;
    const foldFade =
      1 - MathUtils.clamp((gapY - fadeEnd) / anchorCfg.foldFadeSpan + 1, 0, 1);

    // The model hangs a depth in front of the sheet, so a case study's camera
    // flies straight through it. It has to shrink faster than the list fades:
    // its magnification climbs as the camera closes on it, and only a ramp this
    // short outruns that.
    const modelExit = MathUtils.clamp(
      caseStudyStage.progress / CONFIG.caseStudy.MODEL_EXIT_SPAN,
      0,
      1,
    );

    const anchor = modelAnchorRef.current;
    anchor.xFraction = 0;
    anchor.yFraction = gapY;
    anchor.scale =
      (mobile.compact ? .59 : 0) * foldFade * (1 - modelExit);

    const revealEdge =
      -viewport.height / 2 +
      viewport.height * CONFIG.detailsLayout.REVEAL_MARGIN_MULT;

    let changed = false;
    for (const key of DETAILS_SECTION_KEYS) {
      if (revealedRef.current[key] || (key === "skills" && !layout.sectionLines.skills.length)) continue;

      const worldY =
        groupY + sectionTop + (key === "bio" ? bioLift : 0)
        - (key === "bio" && mobile.compact ? layout.bioImageY : layout.sections[key].headingY) * pxTo3DHeight;

      if (worldY > revealEdge) {
        revealedRef.current[key] = true;
        changed = true;
      }
    }

    if (changed) setRevealed({ ...revealedRef.current });
  });

  const experienceItems: DetailsSectionItem[] = useMemo(
    () => layout.sectionLines.experience.map((text) => ({ text })),
    [layout.sectionLines.experience],
  );

  const awardItems = useMemo(() => mobile.compact
    ? achievementsData.map(item => ({
      text: layout.achievementRows.filter(line => line.href === item.link).map(line => line.text).join("\n"),
      href: item.link,
    }))
    : layout.achievementRows, [layout.achievementRows, mobile.compact]);

  const educationItems: DetailsSectionItem[] = useMemo(
    () => layout.sectionLines.education.map((text) => ({ text })),
    [layout.sectionLines.education],
  );

  const coursesItems: DetailsSectionItem[] = useMemo(
    () => layout.sectionLines.courses.map((text) => ({ text })),
    [layout.sectionLines.courses],
  );

  const skillItems: DetailsSectionItem[] = useMemo(
    () => layout.sectionLines.skills.map((text) => ({ text })),
    [layout.sectionLines.skills],
  );

  const shared = {
    headingFontSize: headingSize,
    bodyFontSize: bodySize,
    bodyLineHeight,
    pxTo3DWidth,
  };

  const standardPreview = direction === "a" || (!direction && (!study?.Projects || (layout.projectStage.compact && !device)));
  const content = (
    <group
      position={[0, -sectionTravel, CONFIG.scene.DETAILS_GROUP_Z]}
      ref={rootGroupRef}
    >
      {Lead && layout.preface && (
        <Lead layout={layout.preface} left={preface.align === "body" ? bodyColumnX : leftX}
          top={sectionTop} ready={startTrigger && fontsReady} />
      )}
      <DetailsSection
        heading={DETAILS_SECTION_HEADINGS.experience}
        items={experienceItems}
        headingX={leftX}
        headingY={sectionY("experience").headingY}
        bodyX={bodyColumnX - experienceInset * pxTo3DWidth}
        bodyY={sectionY("experience").bodyY}
        bodyAnchorX="left"
        direction="leftToRight"
        startTrigger={startTrigger && !!revealed.experience}
        headingGroupRef={experienceHeadingRef}
        staggerStep={CONFIG.detailsTimings.BODY_STAGGER_STEP}
        {...shared}
      />

      {skillItems.length > 0 && (
        <DetailsSection
          heading={DETAILS_SECTION_HEADINGS.skills}
          items={skillItems}
          headingX={mobile.compact ? leftX : rightTitleX}
          headingY={sectionY("skills").headingY}
          bodyX={mobile.compact ? leftX : rightX}
          columnWidth={mobile.compact ? (rightX - leftX) * .52 : undefined}
          bodyY={sectionY("skills").bodyY}
          bodyAnchorX={mobile.compact ? "left" : "right"}
          direction={"rightToLeft"}
          startTrigger={startTrigger && !!revealed.skills}
          staggerStep={CONFIG.detailsTimings.SKILLS_STAGGER_STEP}
          {...shared}
        />
      )}

      <FeaturedProjects direction={direction} headingGroupRef={projectsHeadingRef} ready={startTrigger && fontsReady} layout={layout} leftX={leftX} top={sectionY("projects").headingY}
        startTrigger={startTrigger && !!revealed.projects} />

      <DetailsSection
        heading={DETAILS_SECTION_HEADINGS.achievements}
        quietCopy={quietCopy}
        items={awardItems}
        headingX={leftX}
        headingY={sectionY("achievements").headingY}
        bodyX={bodyColumnX + (mobile.compact ? bodySize * .8 : 0)}
        bodyY={sectionY("achievements").bodyY - (mobile.compact ? bodySize * .6 : 0)}
        bodyAnchorX="left"
        direction="leftToRight"
        startTrigger={startTrigger && !!revealed.achievements}
        headingGroupRef={achievementsHeadingRef}
        staggerStep={CONFIG.detailsTimings.BODY_STAGGER_STEP}
        {...shared}
        bodyLineHeight={mobile.compact ? bodySize * 3.2 : bodyLineHeight}
      />

      <DetailsSection
        heading={DETAILS_SECTION_HEADINGS.education}
        quietCopy={quietCopy}
        items={educationItems}
        headingX={leftX}
        headingY={sectionY("education").headingY}
        bodyX={bodyColumnX}
        bodyY={sectionY("education").bodyY}
        bodyAnchorX="left"
        direction="leftToRight"
        startTrigger={startTrigger && !!revealed.education}
        headingGroupRef={educationHeadingRef}
        staggerStep={CONFIG.detailsTimings.BODY_STAGGER_STEP}
        {...shared}
      />

      <DetailsSection
        heading={DETAILS_SECTION_HEADINGS.courses}
        quietCopy={quietCopy}
        items={coursesItems}
        headingX={leftX}
        headingY={sectionY("courses").headingY}
        bodyX={bodyColumnX}
        bodyY={sectionY("courses").bodyY}
        bodyAnchorX="left"
        direction="leftToRight"
        startTrigger={startTrigger && !!revealed.courses}
        headingGroupRef={coursesHeadingRef}
        staggerStep={CONFIG.detailsTimings.BODY_STAGGER_STEP}
        {...shared}
      />

      <BioSection
        groupRef={bioRef}
        heading={DETAILS_SECTION_HEADINGS.bio}
        quietCopy={quietCopy}
        lines={layout.bioLines}
        showImage={!layout.portrait}
        imageX={leftX + layout.bioImageXOffset * pxTo3DWidth}
        imageY={sectionTop - layout.bioImageY * pxTo3DHeight}
        headingX={leftX + layout.bioTextOffset * pxTo3DWidth}
        headingY={sectionY("bio").headingY}
        textY={sectionY("bio").bodyY}
        imageWidth={layout.bioImageWidth * pxTo3DWidth}
        imageHeight={layout.bioImageHeight * pxTo3DHeight}
        textX={leftX + layout.bioTextOffset * pxTo3DWidth}
        headingFontSize={headingSize}
        bodyFontSize={bodySize}
        bodyLineHeight={(layout.bioLineHeight ?? layout.bodyLineHeight) * pxTo3DHeight}
        pxTo3DWidth={pxTo3DWidth}
        startTrigger={startTrigger && !!revealed.bio}
      />
    </group>
  );

  return (
    <>
      {content}
      {standardPreview && <ProjectPreviewOverlay signal={direction === "a"} />}
    </>
  );
}
