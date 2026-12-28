import { Text } from "@react-three/drei";
import { PortfolioHtml } from "../PortfolioHtml";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { MathUtils, type Group, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useAnimationContext } from "@/context/AnimationContext";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useFolioStudy } from "@/context/FolioStudyContext";
import { useHeroTransition } from "@/context/HeroTransitionContext";
import { useSweptColor, useTheme, type ThemeRole } from "@/context/ThemeContext";
import { headerContent, heroContent } from "@/data/content";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { caseStudyStage } from "@/lib/caseStudyStage";
import { mobileComposition } from "@/lib/mobileComposition";
import { measureTextWidth } from "@/lib/textMetrics";
import { AnimatedRevealText } from "../AnimatedRevealText";
import { ProfessionLabel } from "../HeroScene/ProfessionLabel";
import { HeaderItem } from "../HeaderScene/HeaderItem";
import { Clock } from "../HeaderScene/Clock";

type Place = [number, number, number];

function Line({ text, from, to, delay, right = false, role = "textPrimary", light = false }: {
  text: string; from: Place; to?: Place; delay: number; right?: boolean; role?: ThemeRole; light?: boolean;
}) {
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const { size, pxTo3DWidth: unit } = useHeroLayout();
  const reduced = usePrefersReducedMotion();
  const group = useRef<Group>(null);
  const twin = useRef<HTMLDivElement>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const revealed = useRef(false);
  const color = useSweptColor(role, group, useCallback(hex => material.current?.color.set(hex), []));
  const spacing = light ? -.025 : -.055;
  const [x, y, font] = from;
  const [endX, endY, endSize] = to ?? [x, y, font];
  useFrame(() => {
    if (!group.current || !material.current) return;
    const p = progressRef.current;
    const t = MathUtils.smootherstep(p, right ? .245 : 0, right ? .965 : .69);
    const scale = MathUtils.lerp(1, endSize / font, t);
    const offset = !to && !reduced ? MathUtils.smoothstep(p, 0, .6) * size.height * .23 : 0;
    group.current.position.set((MathUtils.lerp(x, endX, t) - size.width / 2) * unit,
      (size.height / 2 - MathUtils.lerp(y, endY, t) + offset) * unit, 0);
    group.current.scale.setScalar(scale);
    const opacity = (1 - caseStudyStage.dim) * (to ? 1 : 1 - MathUtils.smoothstep(p, .02, .38));
    material.current.opacity = revealed.current ? opacity : 0;
    if (twin.current) {
      const transform = `scale(${scale})`;
      if (twin.current.style.transform !== transform) twin.current.style.transform = transform;
      if (twin.current.style.opacity !== String(opacity)) twin.current.style.opacity = String(opacity);
    }
  });
  const title = !!to;
  return (
    <group ref={group} position={[(x - size.width / 2) * unit, (size.height / 2 - y) * unit, 0]}>
      <Text font={light ? FONTS.karlaLight : FONTS.karlaExtraBold} fontSize={font * unit}
        anchorX="left" anchorY="top" lineHeight={1} letterSpacing={spacing}
        renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}>
        {text}
        <meshBasicMaterial ref={material} color={color} transparent opacity={0} depthWrite={false} />
      </Text>
      <PortfolioHtml className="pointer-events-none">
        <div ref={twin} className={`origin-top-left font-karla whitespace-nowrap leading-none text-transparent ${light ? "font-light" : "font-extrabold"}`}
          style={{ fontSize: font, letterSpacing: `${spacing}em` }}>
          <AnimatedRevealText startTrigger={startTrigger} delay={delay}
            direction={right ? "rightToLeft" : "leftToRight"}
            blockColor={title ? "var(--text-primary)" : "var(--text-secondary)"}
            onReveal={() => { revealed.current = true; }}>
            {title && !right ? <h1 aria-label={heroContent.title}>{text}</h1> : <p aria-hidden={title}>{text}</p>}
          </AnimatedRevealText>
        </div>
      </PortfolioHtml>
    </group>
  );
}

export function MobileHero() {
  const withCaption = useFolioStudy()?.caption?.length !== 0;
  const { size: { width: w, height: h }, viewport, leftX, rightX, pxTo3DWidth: unit } = useHeroLayout();
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const { edge, content, horizontal, masthead, signature } = mobileComposition(w, h);
  const fontsReady = useFontsReady();
  const extras = useRef<Group>(null);
  const labels = useRef<Group>(null);
  const roleSize = Math.min(20, Math.max(14, w * .041));
  const [first, ...rest] = heroContent.title.split(" ");
  const last = rest.join(" ");
  const measure = (str: string) => measureTextWidth(str, 100, -.055, fontsReady, 800) / 100;
  const wordSize = Math.min(content * (horizontal ? .47 : 1) / measure(last), h * (horizontal ? .214 : .135));
  const top = horizontal ? h * .21 : h * .108;
  const base = horizontal ? top + wordSize * .85 : h * .79 - wordSize;
  const lineTop = horizontal ? .19 : (top + wordSize) / h + .028;
  const lineBottom = horizontal ? .85 : base / h - .021;
  const statement = heroContent.subtitle.split(" ");
  const copy = [statement.slice(0, 4).join(" "), statement.slice(4, 7).join(" "), statement.slice(7).join(" ")].filter(Boolean);
  const copySize = Math.min(h * (horizontal ? .068 : .039), content * (horizontal ? .47 : .8) / Math.max(...copy.map(measure)));
  const meta = Math.min(18, Math.max(12, w * .035));
  const labelProps = {
    startTrigger, viewportWidth: viewport.width, fontSize: roleSize * unit, pixelFontSize: roleSize,
    paddingY: 7 * unit, lineThickness: unit, lineWidth: viewport.width * (horizontal ? .47 : .93),
    exitStart: .035, exitEnd: .22, exitDistance: viewport.width * .19,
  };
  const timeProps = { startTrigger, calculatedFontSize: meta * unit, pixelFontSize: meta, delay: .48 };
  const column = edge - wordSize * .034;
  const smallX = edge + signature * (measure(first) + .21);

  useFrame(() => {
    if (labels.current) labels.current.visible = caseStudyStage.dim < 1;
    if (!extras.current) return;
    extras.current.position.y = MathUtils.smoothstep(progressRef.current, 0, .48) * viewport.height * .28;
    extras.current.visible = progressRef.current < .48 && caseStudyStage.dim < 1;
  });
  return (
    <>
      <Line text={first} from={[column, top, wordSize]} to={[edge, masthead, signature]} delay={0} />
      <Line text={last} from={[column, base, wordSize]} to={[smallX, masthead, signature]} delay={.12} right />
      <group ref={labels}>
        <ProfessionLabel {...labelProps} scrollProgressRef={progressRef} position={[horizontal ? viewport.width * .05 : leftX, (.5 - lineTop) * viewport.height, 0]}
          align="left" verticalPos="below" direction="leftToRight" lineWidth={horizontal ? 0 : labelProps.lineWidth}>
          {heroContent.professions[0]}
        </ProfessionLabel>
        <ProfessionLabel {...labelProps} scrollProgressRef={progressRef} position={[rightX, (.5 - lineBottom) * viewport.height, 0]}
          align="right" verticalPos="above" direction="rightToLeft">
          {heroContent.professions[1]}
        </ProfessionLabel>
      </group>
      {!horizontal && (
        <group ref={extras} position={[0, 0, 0]}>
          <HeaderItem text={headerContent.coordinates} anchorX="right" {...timeProps}
            position={[rightX, (h / 2 - top - wordSize * .42) * unit, 0]} />
          <Clock {...timeProps} position={[rightX - 6.46 * meta * unit, (h / 2 - top - wordSize * .42 - meta * 1.28) * unit, 0]} />
        </group>
      )}
      {withCaption && copy.map((line, i) => <Line key={i} text={line} delay={.24 + i * .1} role="textSecondary"
        from={[edge, (horizontal ? h * .915 : h * .95) - (copy.length - i) * copySize * .98, copySize]} />)}
      <ScrollMark />
    </>
  );
}

function ScrollMark() {
  const { size, pxTo3DWidth: unit, rightX, viewport } = useHeroLayout();
  const { masthead, horizontal, signature, content } = mobileComposition(size.width, size.height);
  const { startTrigger } = useAnimationContext();
  const { progressRef } = useHeroTransition();
  const { palette } = useTheme();
  const reduced = usePrefersReducedMotion();
  const arrow = useRef<Group>(null);
  const roles = useRef<Group>(null);
  const action = useRef<HTMLButtonElement>(null);
  const scale = Math.min(20, size.width * .045);
  const text = Math.min(17, content * .036, size.height * .036) * unit;
  useFrame(({ clock }) => {
    const p = progressRef.current;
    const visible = startTrigger && !caseStudyStage.open && caseStudyStage.dim < .01;
    if (arrow.current) {
      arrow.current.visible = visible && !horizontal && p < .2;
      arrow.current.scale.setScalar(unit * scale * (1 - MathUtils.smoothstep(p, 0, .2)));
      arrow.current.position.y = -viewport.height * .412 + (reduced ? 0 : Math.sin(clock.elapsedTime * 2.5) * 3 * unit);
    }
    if (action.current) action.current.hidden = !visible || horizontal || p >= .2;
    if (roles.current) {
      const t = MathUtils.smoothstep(p, .68, 1);
      roles.current.position.x = rightX + (1 - t) * viewport.width * .45;
      roles.current.visible = visible && p > .68;
    }
  });
  return (
    <>
      <group ref={arrow} position={[rightX - 18 * unit, 0, 0]}>
        {[-1, 0, 1].map(side => (
          <mesh key={side} position={[side * .32, side ? -.58 : 0, 0]} rotation={[0, 0, -side * Math.PI / 4]}>
            <planeGeometry args={[.092, side ? .98 : 1.86]} />
            <meshBasicMaterial color={palette.textSecondary} />
          </mesh>
        ))}
      </group>
      <PortfolioHtml center position={[rightX - 18 * unit, -viewport.height * .412, 0]}>
        <button ref={action} aria-label={heroContent.scrollHint}
          className="scene-focus size-12 cursor-pointer" onClick={() => {
            window.scrollTo({ top: innerHeight * (CONFIG.scrollTimeline.VIEWPORTS - 1), behavior: reduced ? "instant" : "smooth" });
          }} />
      </PortfolioHtml>
      <group ref={roles} position={[rightX, viewport.height / 2 - (masthead + signature * .5) * unit, 0]}>
        {heroContent.professions.map((label, index) => (
          <Text key={label} font={FONTS.karlaLight} fontSize={text} anchorX="right" anchorY="middle"
            position={[0, (index ? -.6 : .6) * text, 0]} letterSpacing={-.025}
            renderOrder={CONFIG.detailsCurl.ABOVE_EDGE_FADE_RENDER_ORDER}>
            {label}
            <meshBasicMaterial transparent color={palette.textSecondary} />
          </Text>
        ))}
      </group>
    </>
  );
}
