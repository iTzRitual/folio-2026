"use client";

import { PortfolioHtml } from "../PortfolioHtml";
import { Text } from "@react-three/drei";
import { useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Mesh } from "three";
import * as THREE from "three";
import { DETAILS_SECTION_HEADINGS, type DetailsSectionKey } from "@/data/detailsContent";
import { CONFIG } from "@/config/constants";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { useSweptColor, type ThemeRole } from "@/context/ThemeContext";
import { applyCurlShader } from "@/lib/detailsCurl";
import { readTextBounds, sameTextBounds, type TextBounds } from "@/lib/textBounds";
import { CurlRevealBlock } from "./CurlRevealBlock";
import { useCurlFade, useDesktopRevealStudy } from "./useCurlFade";

interface DetailsTextProps {
  text: string;
  children?: ReactNode;
  section?: DetailsSectionKey;
  continuation?: boolean;
  position: [number, number, number];
  anchorX: "left" | "center" | "right";
  anchorY: "top" | "middle" | "bottom";
  calculatedFontSize: number;
  pixelFontSize: number;
  font: string;
  fontWeightClass: "font-light" | "font-black";
  role: ThemeRole;
  startTrigger: boolean;
  quiet?: boolean;
  caption?: { pending: boolean; progress: () => number };
  delay?: number;
  duration?: number;
  direction?: "leftToRight" | "rightToLeft";
  lineHeight?: number;
  letterSpacing?: number;
  htmlLetterSpacingOffset?: number;
  blockRole?: ThemeRole;
  onSync?: (mesh: Mesh) => void;
}

export function DetailsText({
  text,
  children,
  section,
  continuation,
  position,
  anchorX,
  anchorY,
  calculatedFontSize,
  pixelFontSize,
  font,
  fontWeightClass,
  role,
  startTrigger,
  quiet,
  caption,
  delay = 0,
  duration = CONFIG.copy.DURATION,
  direction = "leftToRight",
  lineHeight = 1,
  letterSpacing = -0.03,
  htmlLetterSpacingOffset = CONFIG.detailsLayout.HTML_LETTER_SPACING_OFFSET,
  blockRole,
  onSync,
}: DetailsTextProps) {
  const textRef = useRef<Mesh & { clipRect: number[] | null }>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const blockMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const shownRef = useRef(false);
  const [bounds, setBounds] = useState<TextBounds | null>(null);
  const [skipWipe, setSkipWipe] = useState(false);

  const study = useDesktopRevealStudy();
  const returningToHero = useContext(SceneJourneyContext)?.returningToHero;
  const reading = study?.reading;
  const reveal = useMemo(() => reading?.createInk(), [reading]);
  const elapsed = useRef(0);
  const { groupRef, twinRef } = useCurlFade((visible, delta) => {
    const ink = materialRef.current;
    if (!ink) return;
    if (caption) {
      const mesh = textRef.current;
      if (!mesh || caption.pending) {
        ink.opacity = 0;
        return;
      }
      const t = caption.progress();
      if (t === 1 && ink.opacity === 1 && mesh.position.y === 0) return;
      const { CAPTION_MIN, CAPTION_RISE } = CONFIG.toolkit;
      ink.opacity = CAPTION_MIN + (1 - CAPTION_MIN) * t;
      const rise = calculatedFontSize * CAPTION_RISE * (1 - t);
      mesh.position.y = -rise;
      if (rise && bounds) {
        mesh.clipRect ??= [bounds.minX - calculatedFontSize, 0, bounds.maxX + calculatedFontSize, 0];
        mesh.clipRect[1] = bounds.minY + rise;
        mesh.clipRect[3] = bounds.maxY + rise;
      } else {
        mesh.clipRect = null;
      }
      return;
    }
    if (returningToHero?.current && !reveal) {
      ink.opacity = 1;
      return;
    }
    if (reveal && !shownRef.current) {
      if (!startTrigger || !bounds || (visible === 0 && !elapsed.current)) return;
      if (elapsed.current > 0 || visible >= CONFIG.detailsReveal.MIN_VISIBLE_OPACITY) {
        elapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
      }
      ink.opacity = 1;
      shownRef.current = reveal.expose(
        bounds, calculatedFontSize / pixelFontSize, direction === "rightToLeft",
        role === "textPrimary", delay, skipWipe ? Infinity : elapsed.current,
      );
      return;
    }
    if (!quiet || shownRef.current) {
      ink.opacity = shownRef.current || skipWipe ? 1 : 0;
      return;
    }
    if (!startTrigger || visible < CONFIG.detailsReveal.MIN_VISIBLE_OPACITY) return;
    const pace = CONFIG.projectGallery;
    elapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const after = CONFIG.detailsTimings.HEADING_DELAY + pace.HEADING_WIPE +
      Math.min(delay * pace.COPY_DELAY_MULT, pace.COPY_DELAY_LIMIT);
    const t = THREE.MathUtils.clamp((elapsed.current - after) / pace.COPY_FADE, 0, 1);
    ink.opacity = 1 - (1 - t) ** 3;
    if (t === 1) shownRef.current = true;
  });

  const handleSync = (mesh: Mesh) => {
    const measured = readTextBounds(mesh, caption ? "caption" : "block");
    if (measured) {
      reveal?.measure(mesh, text);
      setBounds((current) =>
        sameTextBounds(current, measured) ? current : measured,
      );
    }
    onSync?.(mesh);
  };

  const color = useSweptColor(
    role,
    groupRef,
    useCallback((hex: string) => {
      materialRef.current?.color.set(hex);
    }, []),
  );

  const revealColor = useSweptColor(
    study ? "textHint" : blockRole ?? role,
    groupRef,
    useCallback((hex: string) => {
      blockMaterialRef.current?.color.set(hex);
    }, []),
  );

  const handleHalfway = useCallback(() => {
    shownRef.current = true;
  }, []);

  const xAlignClass = useMemo(() => {
    if (anchorX === "left") return "left-0";
    if (anchorX === "right") return "-translate-x-full";
    return "-translate-x-1/2";
  }, [anchorX]);

  const yAlignClass = useMemo(() => {
    if (anchorY === "top") return "top-0";
    if (anchorY === "bottom") return "-translate-y-full";
    return "-translate-y-1/2";
  }, [anchorY]);

  return (
    <group position={position} ref={groupRef}>
      <Text
        ref={textRef}
        anchorX={anchorX}
        anchorY={anchorY}
        fontSize={calculatedFontSize}
        font={font}
        lineHeight={lineHeight}
        letterSpacing={letterSpacing}
        glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}
        onSync={handleSync}
      >
        {text}
        <meshBasicMaterial
          key={reveal ? "reading" : "block"}
          ref={materialRef}
          transparent
          opacity={0}
          color={color}
          onBeforeCompile={reveal?.compile ?? applyCurlShader}
        />
      </Text>

      {bounds && !quiet && !reveal && !skipWipe && (
        <CurlRevealBlock
          bounds={bounds}
          color={revealColor}
          cornerRadius={
            (CONFIG.detailsReveal.BLOCK_RADIUS_PX * calculatedFontSize) /
            pixelFontSize
          }
          direction={direction}
          delay={delay}
          duration={duration}
          startTrigger={startTrigger}
          materialRef={blockMaterialRef}
          onHalfway={handleHalfway}
        />
      )}

      <PortfolioHtml className={`${xAlignClass} ${yAlignClass}`}>
        <div
          ref={twinRef}
          hidden={caption?.pending}
          onFocusCapture={section || children ? event => {
            if (section || event.target.matches(":focus-visible")) setSkipWipe(true);
          } : undefined}
          className={`whitespace-nowrap m-0 p-0 text-transparent pointer-events-auto font-karla ${fontWeightClass} leading-none`}
          style={{
            fontSize: `${pixelFontSize}px`,
            letterSpacing: `${letterSpacing + htmlLetterSpacingOffset}em`,
          }}
        >
          {section ? (
            <h2 className="scene-focus m-0 p-0" tabIndex={-1} data-reading-section={section}
              aria-label={DETAILS_SECTION_HEADINGS[section]} style={{ color: "transparent" }}>
              {text}
            </h2>
          ) : children ?? (
            <p className="m-0 p-0" aria-hidden={continuation} style={{ color: "transparent" }}>{text}</p>
          )}
        </div>
      </PortfolioHtml>
    </group>
  );
}
