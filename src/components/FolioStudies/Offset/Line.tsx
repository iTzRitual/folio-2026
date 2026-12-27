import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { OFFSET } from "@/config/studyOffset";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor, type ThemeRole } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";
import { caseStudyStage } from "@/lib/caseStudyStage";
import type { OutlinedText } from "@/lib/troikaText";
import { surnameFit, surnameTravel } from "./motion";

type Placement = [x: number, y: number, size: number];
type LineProps = {
  kind: "first" | "last" | "role" | "sticky" | "caption" | "hint";
  from: Placement;
  to?: Placement;
  intro: RefObject<number>;
  reduced: boolean;
  reflection?: MeshBasicMaterial["onBeforeCompile"];
  children: string;
};

const colors: Record<LineProps["kind"], ThemeRole> = {
  first: "textPrimary",
  last: "textPrimary",
  role: "textBody",
  sticky: "textStacked",
  caption: "textSecondary",
  hint: "textHint",
};

export function Line({ kind, from, to = from, intro, reduced, reflection, children }: LineProps) {
  const { progressRef } = useHeroTransition();
  const { pxTo3DWidth, titleFontSize, viewport } = useHeroLayout();
  const group = useRef<Group>(null);
  const twin = useRef<HTMLDivElement>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const text = useRef<OutlinedText & { outlineOpacity: number; clipRect: number[] }>(null);
  const first = kind === "first";
  const name = first || kind === "last";
  const handoff = useFolioStudy()?.entryProgress?.handoff;
  const transfer = name && handoff ? first ? handoff.first : handoff.last : undefined;
  const sticky = kind === "sticky";
  const right = sticky || kind === "hint";
  const size = name ? titleFontSize : from[2];
  const [roleStart, roleEnd] = OFFSET.roles;
  const roleTravel = size * OFFSET.roleTravelEm;
  const tracking = name ? OFFSET.tracking : CONFIG.professionLabel.LETTER_SPACING;
  const color = useSweptColor(colors[kind], group, useCallback(hex => {
    material.current?.color.set(hex);
    if (text.current && name) text.current.outlineColor = hex;
  }, [name]));
  const previous = useRef({ scale: -1, visible: false, p: -1, dim: -1, intro: -1 });
  const bindTwin = useCallback((element: HTMLDivElement | null) => {
    twin.current = element;
    previous.current.p = -1;
    previous.current.scale = -1;
    previous.current.visible = false;
  }, []);

  useLayoutEffect(() => {
    previous.current.p = -1;
  });

  useFrame(() => {
    const object = group.current;
    if (!object || !material.current) return;
    const p = progressRef.current;
    const last = previous.current;
    if (p === last.p && last.dim === caseStudyStage.dim && last.intro === intro.current) return;
    last.p = p;
    last.dim = caseStudyStage.dim;
    last.intro = intro.current;
    const delay = first ? OFFSET.intro.first : name ? OFFSET.intro.last : OFFSET.intro.copy;
    const entry = transfer === undefined
      ? MathUtils.clamp((intro.current - delay) / OFFSET.intro.reveal, 0, 1)
      : Number(intro.current >= transfer || reduced);
    const lift = reduced ? 0 : (1 - entry) ** 4;
    const fade = sticky ? MathUtils.smoothstep(p, roleStart, roleEnd) : name ? 1 :
      1 - MathUtils.smoothstep(p, 0, kind === "role" ? .32 : .26);
    const alpha = (1 - caseStudyStage.dim) * fade * MathUtils.smoothstep(entry, 0, .32);
    object.visible = alpha > 0;
    if (twin.current && last.visible !== object.visible) {
      twin.current.hidden = !object.visible;
      last.visible = object.visible;
    }
    if (!object.visible) return;
    material.current.opacity = alpha;
    if (name && text.current) text.current.outlineOpacity = alpha;
    const travel = first ? 1 - (1 - p) ** 2.25 : surnameTravel(p);
    const fit = first ? travel : surnameFit(p);
    const scale = MathUtils.lerp(from[2], to[2], fit) / size;
    const arc = kind === "last" && !reduced ? from[2] * OFFSET.nameArc * (p * (1 - p)) ** 2 : 0;
    const slide = sticky && !reduced ? -(1 - fade) * roleTravel : arc;
    const rise = reduced || sticky || name ? 0 : p * viewport.height * .44;
    object.position.set(
      MathUtils.lerp(from[0], to[0], fit) + slide,
      MathUtils.lerp(from[1], to[1], travel) + rise - size * scale * lift,
      0,
    );
    object.scale.setScalar(scale);
    if (text.current) text.current.clipRect[1] = -size * (1.24 - 1.24 * lift);
    if (twin.current && last.scale !== scale) {
      twin.current.style.transform = right ? `translateX(-100%) scale(${scale})` : `scale(${scale})`;
      last.scale = scale;
    }
  }, -2);

  return (
    <group ref={group} visible={false}>
      <Text
        ref={text}
        font={name ? FONTS.karlaExtraBold : FONTS.karlaLight}
        fontSize={size}
        letterSpacing={tracking}
        anchorX={right ? "right" : "left"}
        anchorY="top"
        lineHeight={1}
        clipRect={[-100, -100, 100, 100]}
        outlineWidth={name ? .005 : 0}
        outlineColor={color}
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}
      >
        {children}
        <meshBasicMaterial ref={material} transparent color={color} depthWrite={false} onBeforeCompile={reflection} />
      </Text>
      <PortfolioHtml className="pointer-events-none">
        <div
          ref={bindTwin}
          hidden
          data-hero-title={first ? "" : undefined}
          aria-hidden={kind === "last" || undefined}
          className={`whitespace-nowrap font-karla text-transparent pointer-events-auto leading-none ${name ? "font-extrabold" : "font-light"}`}
          style={{ fontSize: size / pxTo3DWidth, letterSpacing: `${tracking}em`, transformOrigin: right ? "top right" : "top left" }}
        >
          {first ? <h1 aria-label={heroContent.title}>{children}</h1> : <p>{children}</p>}
        </div>
      </PortfolioHtml>
    </group>
  );
}
