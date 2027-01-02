"use client";

import { Text } from "@react-three/drei";
import { PortfolioHtml } from "../PortfolioHtml";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import * as THREE from "three";
import type { Mesh } from "three";
import { AnimatedRevealText } from "../AnimatedRevealText";
import { CONFIG, FONTS } from "@/config/constants";
import { useSweptColor } from "@/context/ThemeContext";
import { useProjectPost } from "@/context/WorkPreviewContext";
import { mixHex } from "@/lib/oklab";
import { HEADER_LAYER } from "../Effects/HeaderExclusionEffect";

interface HeaderItemProps {
  text: string;
  position: [number, number, number];
  anchorX: "left" | "right";
  calculatedFontSize: number;
  pixelFontSize: number;
  startTrigger: boolean;
  bold?: boolean;
  pressed?: boolean;
  hitWidth?: number;
  delay?: number;
  revealMode?: "block" | "fade";
  href?: string;
  onActivate?: () => void;
  onMeasure?: (width: number) => void;
}

export function HeaderItem({
  text,
  position,
  anchorX,
  calculatedFontSize,
  pixelFontSize,
  startTrigger,
  bold = false,
  pressed,
  hitWidth,
  delay = 0,
  revealMode = "block",
  href,
  onActivate,
  onMeasure,
}: HeaderItemProps) {
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const groupRef = useRef<THREE.Group>(null);
  const revealedRef = useRef(false);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const restHex = useRef("");
  const hoverHex = useRef("");
  const hoverCursor = useRef(0);
  const post = useProjectPost();
  const hit = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const aligned = useRef<HTMLElement | null>(null);
  const track = (element: HTMLAnchorElement | HTMLButtonElement | null) => {
    hit.current = element;
    aligned.current = null;
  };
  useLayoutEffect(() => {
    aligned.current = null;
    if (!post?.reader.joined) return;
    const id = requestAnimationFrame(() => { aligned.current = null; });
    return () => cancelAnimationFrame(id);
  });

  const restColor = useSweptColor(
    "textSecondary",
    groupRef,
    useCallback((hex: string) => {
      restHex.current = hex;
    }, []),
  );
  const hoverColor = useSweptColor(
    "hover",
    groupRef,
    useCallback((hex: string) => {
      hoverHex.current = hex;
    }, []),
  );

  useFrame(() => {
    const action = post?.reader.joined && hit.current ? post.reader.actions.get(text) : null;
    if (action && hit.current && aligned.current !== action) {
      const box = hit.current.getBoundingClientRect();
      if (box.width) {
        action.style.setProperty("--hit-left", box.left + "px");
        action.style.setProperty("--hit-top", box.top + "px");
        action.style.setProperty("--hit-width", box.width + "px");
        action.style.setProperty("--hit-height", box.height + "px");
        aligned.current = action;
      }
    } else if (!action) aligned.current = null;
  }, .85);

  useFrame((_, delta) => {
    const material = materialRef.current;
    if (!material) return;

    const action = post?.reader.joined ? post.reader.actions.get(text) : null;
    const hovered = action ? action.matches(":hover, :focus-visible") : hoveredRef.current || focusedRef.current;
    const wanted = hovered ? 1 : 0;
    const step = delta / CONFIG.header.HOVER_DURATION;
    hoverCursor.current =
      wanted > hoverCursor.current
        ? Math.min(wanted, hoverCursor.current + step)
        : Math.max(wanted, hoverCursor.current - step);

    const t = hoverCursor.current;
    material.color.set(
      mixHex(
        restHex.current || restColor,
        hoverHex.current || hoverColor,
        t * t * (3 - 2 * t),
      ),
    );
  });

  const font = bold ? FONTS.karlaExtraBold : FONTS.karlaLight;
  const weightClass = bold ? "font-extrabold" : "font-light";
  const direction = anchorX === "right" ? "rightToLeft" : "leftToRight";

  useEffect(() => {
    if (revealMode !== "fade" || !startTrigger) return;
    const material = materialRef.current;
    if (!material) return;

    const tween = gsap.to(material, {
      opacity: 1,
      duration: CONFIG.header.FADE_DURATION,
      delay,
      ease: "power2.out",
      onStart: () => {
        revealedRef.current = true;
      },
    });
    return () => {
      tween.kill();
    };
  }, [revealMode, startTrigger, delay]);

  const handleSync = (mesh: Mesh) => {
    mesh.layers.set(HEADER_LAYER);
    if (!onMeasure || !mesh.geometry) return;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    if (box) onMeasure(box.max.x - box.min.x);
  };

  const handleEnter = () => {
    if (!revealedRef.current) return;
    hoveredRef.current = true;
    document.body.style.cursor = "pointer";
  };

  const handleLeave = () => {
    hoveredRef.current = false;
    document.body.style.cursor = "auto";
  };

  const twinClass = `scene-focus whitespace-nowrap m-0 p-0 pointer-events-auto font-karla ${weightClass} leading-none block no-underline ${
    anchorX === "right" ? "-translate-x-full" : "left-0"
  } -translate-y-1/2`;
  const twinStyle: React.CSSProperties = {
    fontSize: `${pixelFontSize}px`,
    letterSpacing: `${
      CONFIG.header.LETTER_SPACING + CONFIG.header.HTML_LETTER_SPACING_OFFSET
    }em`,
    color: "transparent",
  };

  const label = (
    <p className="m-0 p-0" aria-hidden={!!href || !!onActivate || text === "/"}>{text}</p>
  );
  const target = CONFIG.mobile.STUDIO.HEADER_TARGET;
  const hitStyle: React.CSSProperties = {
    ...twinStyle,
    touchAction: "manipulation",
    width: "max-content",
    minWidth: target,
    paddingBlock: Math.max(CONFIG.header.HIT_PAD_EM * pixelFontSize, (target - pixelFontSize) / 2),
    marginLeft: hitWidth ? Math.min(0, (hitWidth - target) / 2) : 0,
    textAlign: hitWidth ? "center" : anchorX,
  };

  const twinBody =
    revealMode === "fade" ? (
      label
    ) : (
      <AnimatedRevealText
        delay={delay}
        blockColor="var(--text-secondary)"
        direction={direction}
        startTrigger={startTrigger}
        onReveal={() => {
          revealedRef.current = true;
          if (materialRef.current) materialRef.current.opacity = 1;
        }}
      >
        {label}
      </AnimatedRevealText>
    );

  return (
    <group position={position} ref={groupRef}>
      <Text
        anchorX={anchorX}
        anchorY="middle"
        fontSize={calculatedFontSize}
        font={font}
        lineHeight={1}
        letterSpacing={CONFIG.header.LETTER_SPACING}
        onSync={handleSync}
      >
        {text}
        <meshBasicMaterial
          ref={materialRef}
          transparent
          opacity={0}
          color={restColor}
        />
      </Text>

      <PortfolioHtml
        as="div"
        className="pointer-events-none"
        zIndexRange={[CONFIG.header.HTML_Z_INDEX, CONFIG.header.HTML_Z_INDEX]}
      >
        {href ? (
          <a
            ref={track}
            href={href}
            aria-label={text}
            className={`${twinClass} relative`}
            style={hitStyle}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            onFocus={() => { focusedRef.current = true; }}
            onBlur={() => { focusedRef.current = false; }}
          >
            {twinBody}
          </a>
        ) : onActivate ? (
          <button
            ref={track}
            type="button"
            aria-label={text}
            className={`${twinClass} relative bg-transparent border-0 cursor-pointer`}
            style={hitStyle}
            aria-pressed={pressed}
            onClick={onActivate}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            onFocus={() => { focusedRef.current = true; }}
            onBlur={() => { focusedRef.current = false; }}
          >
            {twinBody}
          </button>
        ) : (
          <div className={twinClass} style={twinStyle}>
            {twinBody}
          </div>
        )}
      </PortfolioHtml>
    </group>
  );
}
