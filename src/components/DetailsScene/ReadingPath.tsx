"use client";

import { PortfolioHtml } from "../PortfolioHtml";
import { useFrame } from "@react-three/fiber";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { Group } from "three";
import { CONFIG } from "@/config/constants";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlUniforms } from "@/lib/detailsCurl";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { positionReadingSpiral, sheetProjection, spiralPhase } from "@/lib/readingSpiral";

const Projection = createContext(0);

function restoreSheet() {
  curlUniforms.uCurlSheetZ.value = CONFIG.scene.DETAILS_GROUP_Z;
  curlUniforms.uCurlSlopeX.value = 0;
}

export function ReadingPath({ children, layout }: { children: ReactNode; layout: DetailsLayout }) {
  const [spiral] = useState(() => new URLSearchParams(window.location.search).get("motion") === "spiral");
  const reduced = usePrefersReducedMotion();
  const enabled = spiral && !reduced;
  const { viewport, size, pxTo3DWidth } = useHeroLayout();
  const { progressRef, detailsScrollRef } = useHeroTransition();
  const group = useRef<Group>(null);

  useLayoutEffect(() => {
    if (!enabled && group.current) {
      group.current.position.set(0, 0, 0);
      group.current.rotation.set(0, 0, 0);
    }
    return restoreSheet;
  }, [enabled]);

  useFrame(() => {
    const sheet = group.current;
    if (!sheet || !enabled) return;
    const angle = caseStudyStage.open || caseStudyStage.progress > 0
      ? 0
      : spiralPhase(progressRef.current, detailsScrollRef.current, layout, size.height);
    positionReadingSpiral(sheet, angle, viewport.width, viewport.height);
    const slope = -Math.tan(sheet.rotation.y);
    curlUniforms.uCurlSlopeX.value = slope;
    curlUniforms.uCurlSheetZ.value = sheet.position.z - slope * sheet.position.x +
      CONFIG.scene.DETAILS_GROUP_Z / Math.cos(sheet.rotation.y);
  }, -3);

  return (
    <Projection.Provider value={enabled ? pxTo3DWidth : 0}>
      <group ref={group}>{children}</group>
    </Projection.Provider>
  );
}

type SheetHtmlProps = Pick<ComponentProps<typeof PortfolioHtml>, "position" | "center" | "className" | "children">;

export function SheetHtml({ center, position, className, children }: SheetHtmlProps) {
  const unit = useContext(Projection);
  if (!unit) return <PortfolioHtml center={center} position={position} className={className}>{children}</PortfolioHtml>;
  return <ProjectedHtml center={center} position={position} className={className} unit={unit}>{children}</ProjectedHtml>;
}

function ProjectedHtml({ center, position, className, children, unit }: SheetHtmlProps & { unit: number }) {
  const view = useRef<HTMLDivElement>(null);
  const project = useMemo(() => sheetProjection(unit), [unit]);

  return (
    <PortfolioHtml position={position} calculatePosition={(object, camera, size) => project(object, camera, size, view.current)}>
      <div ref={view} style={{ transformOrigin: "0 0", width: "max-content", pointerEvents: "none" }}>
        <div className={className} style={center ? { transform: "translate(-50%, -50%)" } : undefined}>
          {children}
        </div>
      </div>
    </PortfolioHtml>
  );
}
