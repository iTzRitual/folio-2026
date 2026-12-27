import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { Group, MathUtils, MeshBasicMaterial } from "three";
import { PortfolioHtml } from "@/components/PortfolioHtml";
import { CONFIG, FONTS } from "@/config/constants";
import { PRISM } from "@/config/studyPrism";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { heroContent } from "@/data/content";

export type Phase = { intro: number; progress: number; presence: number };

const lines = {
  subtitle: heroContent.subtitle.replace(" and ", "\nand "),
  hint: `( ${heroContent.scrollHint} )`,
  roles: heroContent.professions.join("\n"),
};

export function Caption({ item, phase, reduced }: { item: keyof typeof lines; phase: RefObject<Phase>; reduced: boolean }) {
  const { leftX, rightX, viewport, titleSettledBottomY, titleSettledFontSize, pxTo3DWidth } = useHeroLayout();
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const paragraph = useRef<HTMLParagraphElement>(null);
  const roles = item === "roles";
  const hint = item === "hint";
  const anchor = roles ? "right" : hint ? "center" : "left";
  const x = roles ? rightX : hint ? 0 : leftX;
  const size = (rightX - leftX) * (roles ? CONFIG.heroLayout.PROFESSION_FONT_SIZE : hint ? PRISM.hintSize : PRISM.captionSize);
  const color = useSweptColor(roles ? "textStacked" : hint ? "textHint" : "textBody", group, hex => {
    material.current?.color.set(hex);
  });
  const start = viewport.height * (PRISM.footerInset - .5);
  const end = titleSettledBottomY + titleSettledFontSize * .5;
  const lineHeight = 1.2;
  const spacing = CONFIG.professionLabel.LETTER_SPACING;
  const offset = roles ? "-100%" : hint ? "-50%" : "0";

  useFrame(() => {
    const node = group.current;
    const label = paragraph.current;
    if (!node || !material.current) return;
    const { intro, progress, presence } = phase.current;
    const reveal = MathUtils.smoothstep(intro, hint ? .42 : .22, hint ? .84 : .65);
    const exit = MathUtils.smoothstep(progress, 0, PRISM.captionEnd);
    const fade = reduced && roles ? MathUtils.smoothstep(progress, PRISM.titleFitEnd, PRISM.rolesEnd) : 0;
    const opacity = presence * reveal * (roles && !reduced ? 1 : 1 - exit + fade);
    node.visible = opacity > 0;
    material.current.opacity = opacity;
    if (label && label.hidden === node.visible) label.hidden = !node.visible;
    if (!node.visible) return;
    if (reduced) {
      node.position.y = fade > 0 ? end : start;
      return;
    }
    const move = MathUtils.smoothstep(progress, PRISM.rolesStart, PRISM.rolesEnd);
    node.position.y = (roles ? MathUtils.lerp(start, end, move) : start + size * exit) - size * (1 - reveal);
  }, -1);

  return (
    <group ref={group} position={[x, start, 0]}>
      <Text
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER + 2}
        font={FONTS.karlaLight}
        anchorX={anchor}
        anchorY="middle"
        textAlign={anchor}
        lineHeight={lineHeight}
        fontSize={size}
        letterSpacing={spacing}
      >
        {lines[item]}
        <meshBasicMaterial ref={material} color={color} transparent />
      </Text>
      <PortfolioHtml as="div" className="pointer-events-auto">
        <p
          ref={paragraph}
          className="m-0 whitespace-pre font-karla font-light text-transparent"
          style={{
            transform: `translate(${offset}, -50%)`,
            textAlign: anchor,
            fontSize: size / pxTo3DWidth,
            letterSpacing: `${spacing}em`,
            lineHeight,
          }}
        >
          {lines[item]}
        </p>
      </PortfolioHtml>
    </group>
  );
}
