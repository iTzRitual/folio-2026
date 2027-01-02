"use client";

import { PortfolioHtml } from "../PortfolioHtml";
import { Text } from "@react-three/drei";
import { LINK_ARROW_URL, useColorTexture } from "@/hooks/useColorTexture";
import gsap from "gsap";
import {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
} from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import type { Group, Mesh } from "three";
import * as THREE from "three";
import { CONFIG } from "../../config/constants";
import { useSweptColor, type ThemeRole } from "@/context/ThemeContext";
import { SceneJourneyContext } from "@/context/SceneJourneyContext";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { curlFadePowerShader, curlRowTransform } from "@/lib/detailsCurl";
import {
  readTextBounds,
  sameTextBounds,
  type TextBounds,
} from "@/lib/textBounds";
import { CurlRevealBlock } from "./CurlRevealBlock";
import { LinkButtonPlate } from "./LinkButtonPlate";
import { useCurlFade, useDesktopRevealStudy } from "./useCurlFade";
import { useSceneCapabilities } from "@/context/SceneCapabilitiesContext";
import { mixHex } from "@/lib/oklab";

// Built once instead of on every hover enter and leave.
const FINE_POINTER_QUERY =
  typeof window === "undefined"
    ? null
    : window.matchMedia("(hover: hover) and (pointer: fine)");
const REDUCED_MOTION_QUERY =
  typeof window === "undefined"
    ? null
    : window.matchMedia("(prefers-reduced-motion: reduce)");

export interface ProjectLinkPreview {
  slug: string;
  active: boolean;
  inactiveOpacity?: { light: number; dark: number };
  onPointerMove: (event: PointerEvent) => void;
  onFocusChange: (focused: boolean) => void;
  focusFilm: (from: HTMLAnchorElement) => void;
}

interface DetailsLinkProps {
  preview?: ProjectLinkPreview;
  text: string;
  href: string;
  position: [number, number, number];
  anchorX: "left" | "center" | "right";
  anchorY: "top" | "middle" | "bottom";
  calculatedFontSize: number;
  pixelFontSize: number;
  font: string;
  fontWeightClass: "font-light" | "font-black" | string;
  role: ThemeRole;
  startTrigger: boolean;
  delay?: number;
  duration?: number;
  direction?: "leftToRight" | "rightToLeft";
  lineHeight?: number;
  letterSpacing?: number;
  htmlLetterSpacingOffset?: number;
  /** Row-to-row spacing in em, used to close the dead space between links. */
  rowPitchEm?: number;
  blockRole?: ThemeRole;
  onSync?: (mesh: Mesh) => void;
}

export function DetailsLink({
  preview,
  text,
  href,
  position,
  anchorX,
  anchorY,
  calculatedFontSize,
  pixelFontSize,
  font,
  fontWeightClass,
  role,
  startTrigger,
  delay = 0,
  duration = CONFIG.copy.DURATION,
  direction = "leftToRight",
  lineHeight = 1,
  letterSpacing = -0.03,
  htmlLetterSpacingOffset = -0.004,
  rowPitchEm,
  blockRole,
  onSync,
}: DetailsLinkProps) {
  const { inputMode } = useSceneCapabilities();
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const arrowRef = useRef<THREE.MeshBasicMaterial>(null);
  const plateRef = useRef<THREE.MeshBasicMaterial>(null);
  const arrowMeshRef = useRef<THREE.Mesh>(null);

  const blockMaterialRef = useRef<THREE.MeshBasicMaterial>(null);

  const pressGroupRef = useRef<Group>(null);
  const pressed = useRef(false);
  const interactiveRef = useRef(false);
  const hitCurlRef = useRef<Group>(null);
  const hitMeshRef = useRef<Mesh>(null);
  const hitCenterYRef = useRef(0);
  const hitHalfHeightRef = useRef(0);
  const curlWorld = useRef(new THREE.Vector3());
  const syncHoverRef = useRef<() => void>(() => {});
  // Only the hit plane reports the pointer. The twin used to report it too, but
  // a transform sliding out from under a stationary cursor fires no DOM leave,
  // so its answer went stale the moment the list scrolled.
  const pointerInsideRef = useRef(false);
  const focusedRef = useRef(false);
  const actionRef = useRef<HTMLAnchorElement | HTMLButtonElement>(null);
  const actionContainerRef = useRef<HTMLDivElement>(null);
  const attachActionRef = useCallback((element: HTMLAnchorElement | HTMLButtonElement | null) => {
    actionRef.current = element;
  }, []);
  const hoveredRef = useRef(false);
  const plateShownRef = useRef(false);
  const reading = useDesktopRevealStudy()?.reading;
  const returningToHero = useContext(SceneJourneyContext)?.returningToHero;
  const plateElapsed = useRef(0);
  const restHexRef = useRef("");
  const activeHexRef = useRef("");
  const activeCursorRef = useRef(0);

  const { groupRef, twinRef } = useCurlFade<HTMLDivElement>(
    (visibility, delta) => {
      let shown = plateShownRef.current || returningToHero?.current ? 1 : 0;
      if (reading && !plateShownRef.current && startTrigger &&
        (plateElapsed.current > 0 || visibility >= CONFIG.detailsReveal.MIN_VISIBLE_OPACITY)) {
        plateElapsed.current += Math.min(delta, CONFIG.detailsReveal.MAX_FRAME_DELTA);
        shown = reading.plateOpacity(plateElapsed.current);
        plateShownRef.current = shown === 1;
      }
      if (materialRef.current) materialRef.current.opacity = shown;
      if (arrowRef.current) arrowRef.current.opacity = shown;
      if (plateRef.current) plateRef.current.opacity = shown;

      const interactive = plateShownRef.current && visibility > CONFIG.detailsLink.INTERACT_MIN_OPACITY;
      if (interactive === interactiveRef.current) return;
      interactiveRef.current = interactive;
      if (actionContainerRef.current) actionContainerRef.current.inert = !interactive;
      syncHoverRef.current();
    },
  );

  useLayoutEffect(() => {
    if (actionContainerRef.current) actionContainerRef.current.inert = !interactiveRef.current;
  });

  // The curl is a vertex shader, invisible to the raycaster. Sending the row's
  // own edges through it and spanning the chord between them keeps the hit area
  // under the glyphs, and keeps consecutive rows tiling: a rigid rotation about
  // each centre opened a crack on every boundary, and the hover fell through it.
  const gesture = CONFIG.projectGesture;

  const setPressScale = (to: number) => {
    const group = pressGroupRef.current;
    if (!group) return;
    if (REDUCED_MOTION_QUERY?.matches) {
      group.scale.setScalar(to);
      return;
    }
    gsap.to(group.scale, {
      x: to,
      y: to,
      z: to,
      duration: gesture.PRESS_DURATION,
      ease: "power2.out",
      overwrite: true,
    });
  };

  const detachRef = useRef<(() => void) | null>(null);
  const detachPressWatchers = () => {
    detachRef.current?.();
    detachRef.current = null;
  };

  const endPress = () => {
    if (!pressed.current) return;
    pressed.current = false;
    setPressScale(1);
    detachPressWatchers();
  };

  const attachPressWatchers = () => {
    detachPressWatchers();
    const abort = () => endPress();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") endPress();
    };
    window.addEventListener("pointerup", abort);
    window.addEventListener("pointercancel", abort);
    window.addEventListener("blur", abort);
    window.addEventListener("keydown", onKey);
    detachRef.current = () => {
      window.removeEventListener("pointerup", abort);
      window.removeEventListener("pointercancel", abort);
      window.removeEventListener("blur", abort);
      window.removeEventListener("keydown", onKey);
    };
  };

  const startPress = (event: ThreeEvent<PointerEvent>) => {
    if (!interactiveRef.current || !FINE_POINTER_QUERY?.matches) return;
    // The rows are still in the scene behind an open case study, and the camera
    // now looks at them from a hand's width away — a press landing on one is
    // the pointer's, never the reader's.
    if (caseStudyStage.open) return;
    if (event.button !== 0 || pressed.current) return;
    event.stopPropagation();
    pressed.current = true;
    setPressScale(gesture.PRESS_SCALE);
    attachPressWatchers();
  };

  const finishPress = (event: ThreeEvent<PointerEvent>) => {
    if (!pressed.current || event.button !== 0) return;
    event.stopPropagation();
    endPress();
    actionRef.current?.click();
  };

  useEffect(() => detachPressWatchers, []);

  const color = useSweptColor(
    role,
    groupRef,
    useCallback((hex: string) => {
      restHexRef.current = hex;
    }, []),
  );

  const activeColor = useSweptColor(
    "hover",
    groupRef,
    useCallback((hex: string) => {
      activeHexRef.current = hex;
    }, []),
  );

  useFrame((_, delta) => {
    if (preview && groupRef.current) {
      const offset = calculatedFontSize * CONFIG.cvProjects.ACTIVE_OFFSET;
      const pos = groupRef.current.position;
      const x = position[0] + (preview.active ? offset : 0);
      pos.x = REDUCED_MOTION_QUERY?.matches ? x : THREE.MathUtils.damp(pos.x, x, CONFIG.detailsLayout.PROJECT_ROW_EASE, delta);
      if (preview.inactiveOpacity !== undefined && plateRef.current && (plateShownRef.current || reading)) {
        const emphasis = THREE.MathUtils.smoothstep(pos.x - position[0], 0, offset);
        const { light, dark } = preview.inactiveOpacity;
        const rest = THREE.MathUtils.lerp(light, dark, plateRef.current.color.r);
        plateRef.current.opacity *= THREE.MathUtils.lerp(rest, 1, emphasis);
      }
    }
    const wanted = focusedRef.current && !preview ? 1 : 0;
    const step = delta / CONFIG.header.HOVER_DURATION;
    activeCursorRef.current =
      wanted > activeCursorRef.current
        ? Math.min(wanted, activeCursorRef.current + step)
        : Math.max(wanted, activeCursorRef.current - step);
    const activeMix = activeCursorRef.current;
    const mixed = mixHex(
      restHexRef.current || color,
      activeHexRef.current || activeColor,
      activeMix * activeMix * (3 - 2 * activeMix),
    );
    materialRef.current?.color.set(mixed);
    arrowRef.current?.color.set(mixed);

    const curl = hitCurlRef.current;
    const group = groupRef.current;
    if (!curl || !group) return;

    const baseY = hitCenterYRef.current;
    const half = hitHalfHeightRef.current;
    const groupWorldY = group.getWorldPosition(curlWorld.current).y;
    const topWorldY = groupWorldY + baseY + half;
    const bottomWorldY = groupWorldY + baseY - half;
    const top = curlRowTransform(topWorldY);
    const bottom = curlRowTransform(bottomWorldY);

    const topY = topWorldY + top.dy;
    const bottomY = bottomWorldY + bottom.dy;
    const spanY = topY - bottomY;
    const spanZ = top.dz - bottom.dz;
    const span = Math.hypot(spanY, spanZ);

    curl.position.y = (topY + bottomY) / 2 - groupWorldY;
    curl.position.z = (top.dz + bottom.dz) / 2;
    curl.rotation.x = Math.atan2(spanZ, spanY);
    curl.scale.y = half > 1e-6 && span > 1e-6 ? span / (half * 2) : 1;
  });

  const [textDimensions, setTextDimensions] = useState({
    width: 0,
    minY: 0,
    maxY: 0,
  });
  // One texture for every link. Loading per instance let the HTTP cache dedupe
  // the request but still produced one THREE.Texture and one GPU upload each.
  const arrowTex = useColorTexture(LINK_ARROW_URL);
  const [revealBounds, setRevealBounds] = useState<TextBounds | null>(null);

  const revealColor = useSweptColor(
    blockRole ?? role,
    groupRef,
    useCallback((hex: string) => {
      plateRef.current?.color.set(hex);
      blockMaterialRef.current?.color.set(hex);
    }, []),
  );

  const handleHalfway = useCallback(() => {
    plateShownRef.current = true;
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

  const handleSync = (mesh: Mesh) => {
    const measured = readTextBounds(mesh);
    if (measured) {
      setRevealBounds((current) =>
        sameTextBounds(current, measured) ? current : measured,
      );
    }

    if (mesh?.geometry) {
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        const { max, min } = mesh.geometry.boundingBox;
        setTextDimensions({ width: max.x - min.x, minY: min.y, maxY: max.y });
      }
    }
    if (onSync) onSync(mesh);
  };

  const inkShader = useMemo(
    () => curlFadePowerShader(CONFIG.detailsLink.BUTTON_TEXT_FADE_POWER),
    [],
  );

  // A row is only as tall as its own line, so consecutive rows leave a strip
  // of nothing between them — enough to drop the hover and bounce the model
  // back mid-way to the next project. Half the leftover pitch above and below
  // makes the rows tile exactly, without touching the layout.
  const hitPadEm = rowPitchEm
    ? Math.max((rowPitchEm - lineHeight) / 2, 0)
    : 0;

  const arrowSize = calculatedFontSize * CONFIG.detailsLink.ARROW_SIZE_MULT;
  const arrowGap = calculatedFontSize * CONFIG.detailsLink.ARROW_GAP_MULT;
  const arrowX = textDimensions.width + arrowGap + arrowSize / 2;
  const arrowY =
    -calculatedFontSize * 0.15 - 1.5 * (calculatedFontSize / pixelFontSize);

  const finePointer = () => FINE_POINTER_QUERY?.matches === true;
  const reducedMotion = () => REDUCED_MOTION_QUERY?.matches === true;

  const syncHover = () => {
    const wanted = (pointerInsideRef.current || focusedRef.current) && interactiveRef.current;
    if (wanted === hoveredRef.current) return;
    hoveredRef.current = wanted;
    if (wanted) handleEnter();
    else handleLeave();
  };

  const setPointerInside = (inside: boolean) => {
    if (!finePointer()) return;
    pointerInsideRef.current = inside;
    syncHover();
  };

  const handleEnter = () => {
    if (pointerInsideRef.current) document.body.style.cursor = "pointer";
    if (reducedMotion()) return;

    if (arrowMeshRef.current) {
      const nudge = arrowSize * CONFIG.detailsLink.ARROW_NUDGE_FACTOR;
      gsap.to(arrowMeshRef.current.position, {
        x: arrowX + nudge,
        y: arrowY + nudge,
        duration: CONFIG.detailsLink.ARROW_DURATION,
        ease: "power2.out",
        overwrite: true,
      });
    }
  };

  const handleLeave = () => {
    document.body.style.cursor = "auto";
    endPress();
    if (arrowMeshRef.current) {
      gsap.to(arrowMeshRef.current.position, {
        x: arrowX,
        y: arrowY,
        duration: CONFIG.detailsLink.ARROW_DURATION,
        ease: "power2.out",
        overwrite: true,
      });
    }
  };

  useEffect(() => {
    syncHoverRef.current = syncHover;
  });

  useEffect(() => {
    if (!arrowMeshRef.current) return;
    gsap.to(arrowMeshRef.current.position, {
      x: arrowX,
      y: arrowY,
      duration: CONFIG.detailsLink.ARROW_DURATION,
      ease: "power2.out",
      overwrite: true,
    });
  }, [arrowX, arrowY]);

  const padX = calculatedFontSize * CONFIG.detailsLink.BUTTON_PAD_X_EM;
  const padY = calculatedFontSize * CONFIG.detailsLink.BUTTON_PAD_Y_EM;
  const contentMaxX = arrowGap + arrowSize;

  const buttonBounds = useMemo(
    () =>
      revealBounds && {
        minX: revealBounds.minX - padX,
        maxX: revealBounds.maxX + contentMaxX + padX,
        minY: revealBounds.minY - padY,
        maxY: revealBounds.maxY + padY,
      },
    [revealBounds, contentMaxX, padX, padY],
  );

  const buttonRadius =
    (CONFIG.detailsReveal.BLOCK_RADIUS_PX * calculatedFontSize) / pixelFontSize;

  const hitPad = hitPadEm * calculatedFontSize;
  const hit = revealBounds &&
    buttonBounds && {
      width: buttonBounds.maxX - buttonBounds.minX,
      height: revealBounds.maxY - revealBounds.minY + hitPad * 2,
      centerX: (buttonBounds.minX + buttonBounds.maxX) / 2,
      centerY: (revealBounds.minY + revealBounds.maxY) / 2,
    };
  const hitCenterY = hit ? hit.centerY : 0;
  const hitHalfHeight = hit ? hit.height / 2 : 0;
  useEffect(() => {
    hitCenterYRef.current = hitCenterY;
    hitHalfHeightRef.current = hitHalfHeight;
  }, [hitCenterY, hitHalfHeight]);

  const twinClass = `scene-focus whitespace-nowrap m-0 p-0 pointer-events-auto font-karla ${fontWeightClass} leading-none block relative no-underline`;
  const twinStyle = {
    fontSize: `${pixelFontSize}px`,
    whiteSpace: "pre" as const,
    letterSpacing: `${letterSpacing + htmlLetterSpacingOffset}em`,
  };
  const focus = () => {
    focusedRef.current = true;
    preview?.onFocusChange(true);
    syncHover();
  };
  const blur = () => {
    focusedRef.current = false;
    preview?.onFocusChange(false);
    syncHover();
  };
  const twinContent = (
    <>
      {hitPadEm > 0 && (
        <span
          aria-hidden
          className="absolute inset-x-0 block"
          style={{ top: `${-hitPadEm}em`, bottom: `${-hitPadEm}em` }}
        />
      )}
      <p className="m-0 p-0" style={{ color: "transparent" }}>
        {text}
        <span className="inline-block" style={{ width: `${(arrowGap + arrowSize) / calculatedFontSize + CONFIG.detailsLink.ARROW_TWIN_OVERHANG_EM}em` }}>
          &#8203;
        </span>
      </p>
    </>
  );

  return (
    <group position={position} ref={groupRef}>
      <group ref={pressGroupRef} position={[0, hitCenterY, 0]}>
      <group position={[0, -hitCenterY, 0]}>
      <Text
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
          ref={materialRef}
          transparent
          opacity={0}
          color={color}
          onBeforeCompile={inkShader}
        />
      </Text>

      {textDimensions.width > 0 && (
        <mesh ref={arrowMeshRef} position={[arrowX, arrowY, 0]}>
          <planeGeometry
            args={[arrowSize, arrowSize, 1, CONFIG.detailsCurl.ARROW_SEGMENTS]}
          />
          <meshBasicMaterial
            ref={arrowRef}
            map={arrowTex}
            color={color}
            transparent
            opacity={0}
            onBeforeCompile={inkShader}
          />
        </mesh>
      )}

      {buttonBounds && (
        <LinkButtonPlate
          bounds={buttonBounds}
          color={revealColor}
          cornerRadius={buttonRadius}
          materialRef={plateRef}
        />
      )}
      </group>
      </group>

      {buttonBounds && !reading && (
          <CurlRevealBlock
            bounds={buttonBounds}
            color={revealColor}
            cornerRadius={buttonRadius}
            direction={direction}
            delay={delay}
            duration={duration}
            startTrigger={startTrigger}
            materialRef={blockMaterialRef}
            onHalfway={handleHalfway}
            segments={CONFIG.detailsReveal.BUTTON_SEGMENTS}
            renderOrder={1}
          />
      )}

      {hit && (
        <group ref={hitCurlRef} position={[0, hit.centerY, 0]}>
          <mesh
            ref={hitMeshRef}
            position={[hit.centerX, 0, 0]}
            onPointerOver={() => setPointerInside(true)}
            onPointerMove={preview ? (event) => {
              if (interactiveRef.current) preview.onPointerMove(event.nativeEvent);
            } : undefined}
            onPointerOut={() => setPointerInside(false)}
            onPointerDown={startPress}
            onPointerUp={finishPress}
          >
            <planeGeometry args={[hit.width, hit.height]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      )}

      <PortfolioHtml className={`${xAlignClass} ${yAlignClass}`}>
        <div ref={twinRef}>
          <div ref={actionContainerRef}>
            <a
              ref={attachActionRef}
              data-featured-project={preview?.slug}
              data-active={preview?.active}
              aria-keyshortcuts={preview ? "ArrowRight" : undefined}
              onKeyDown={preview ? (event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  preview.focusFilm(event.currentTarget);
                }
              } : undefined}
              onPointerMove={preview ? (event) => preview.onPointerMove(event.nativeEvent) : undefined}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onFocus={focus}
              onBlur={blur}
              onClick={(event) => {
                if (inputMode === "fine" && event.detail > 0) event.preventDefault();
              }}
              className={twinClass}
              style={twinStyle}
            >
              {twinContent}
            </a>
          </div>
        </div>
      </PortfolioHtml>
    </group>
  );
}
