import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { SPACE } from "@/config/studySpace";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor, type ThemeRole } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import type { OutlinedText } from "@/lib/troikaText";
import type { Frame } from "./layout";

interface LineProps {
  frame: RefObject<Frame | null>;
  place: (frame: Frame) => [x: number, y: number, size: number, opacity: number];
  size: number;
  children: string;
  title?: "first" | "last";
  color?: ThemeRole;
  right?: boolean;
}

export function Line({ frame, place, size, children, title, color, right }: LineProps) {
  const { pxTo3DWidth } = useHeroLayout();
  const handoff = useFolioStudy()?.entryProgress?.handoff;
  const transfer = title ? handoff?.[title] : undefined;
  const delay = title ? 0 : SPACE.entry.copy;
  const [start, end] = handoff ? SPACE.signal.copy : [delay, delay + SPACE.entry.fade];
  const group = useRef<Group>(null);
  const painted = useRef<Frame | null>(null);
  const twin = useRef<HTMLDivElement>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const text = useRef<OutlinedText & { outlineOpacity: number }>(null);
  const tracking = title ? SPACE.karla.tracking : CONFIG.professionLabel.LETTER_SPACING;
  const tint = useSweptColor(color ?? (title ? "textPrimary" : "textBody"), group, hex => {
    ink.current?.color.set(hex);
    if (text.current && title) text.current.outlineColor = hex;
  });

  useLayoutEffect(() => {
    painted.current = null;
  });

  useFrame(() => {
    const node = group.current;
    const state = frame.current;
    if (!state || !node || !ink.current || (painted.current === state && twin.current)) return;
    painted.current = state;
    const [x, y, em, opacity] = place(state);
    const presence = transfer === undefined ? MathUtils.smoothstep(state.entry, start, end) : Number(state.entry >= transfer);
    const alpha = opacity * state.alpha * presence * (title ? 1 : 1 - (state.wash ?? 0));
    node.visible = alpha > 0;
    if (twin.current && twin.current.hidden === node.visible) twin.current.hidden = !node.visible;
    if (!node.visible) return;
    const scale = em / size;
    if (twin.current && (node.scale.x !== scale || !twin.current.style.transform)) {
      twin.current.style.transform = right ? `translateX(-100%) scale(${scale})` : `scale(${scale})`;
    }
    node.position.set(x, y, 0);
    node.scale.setScalar(scale);
    ink.current.opacity = alpha;
    if (text.current && title) text.current.outlineOpacity = alpha;
  }, -2);

  return (
    <group ref={group} visible={false}>
      <Text
        ref={text}
        font={title ? FONTS.karlaExtraBold : FONTS.karlaLight}
        fontSize={size}
        letterSpacing={tracking}
        anchorX={right ? "right" : "left"}
        anchorY="top"
        lineHeight={1}
        outlineWidth={title ? SPACE.karla.outline : 0}
        outlineColor={tint}
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}
      >
        {children}
        <meshBasicMaterial ref={ink} transparent color={tint} depthWrite={false} />
      </Text>
      <PortfolioHtml className="pointer-events-none">
        <div
          ref={twin}
          hidden
          data-hero-word={title}
          data-hero-title={title === "first" ? "" : undefined}
          aria-hidden={title === "last" || undefined}
          className={`whitespace-nowrap font-karla text-transparent pointer-events-auto leading-none ${title ? "font-extrabold" : "font-light"}`}
          style={{ fontSize: size / pxTo3DWidth, letterSpacing: `${tracking}em`, transformOrigin: right ? "top right" : "top left" }}
        >
          {title === "first" ? <h1 aria-label={heroContent.title}>{children}</h1> : <p>{children}</p>}
        </div>
      </PortfolioHtml>
    </group>
  );
}
