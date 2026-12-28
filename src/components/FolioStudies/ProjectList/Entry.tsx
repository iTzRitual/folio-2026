import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef } from "react";
import { MathUtils, Vector2, type Group, type MeshBasicMaterial, type Texture } from "three";
import { CurlRevealBlock } from "@/components/DetailsScene/CurlRevealBlock";
import { CONFIG, FONTS } from "@/config/constants";
import { INDEX as L } from "@/config/studyLists";
import { INDEX_TYPE } from "@/config/studyIndexType";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { projectCaptions } from "@/data/content";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection as screen } from "@/lib/projectGallery";
import { roundedCurlShader } from "@/lib/revealBlockShader";
import { ProjectTarget } from "../Projection/ProjectTarget";
import type { ProjectionState } from "../Projection/types";
import { indexRow, type IndexEntry, type IndexLayout } from "./layout";
import { invertOnBand, titlePrism } from "./materials";
import type { ListMotion } from "./motion";

interface Props extends ProjectionState {
  layout: IndexLayout;
  row: IndexEntry;
  motion: ListMotion;
  poster?: Texture;
  startTrigger: boolean;
}

const flat = { transparent: true, depthWrite: false };
const spliceMask = roundedCurlShader({ value: new Vector2(.5 * L.splice.height / L.splice.cap, .5) });

function place(x: number, y: number, k = 1) {
  return `translate3d(${x * screen}px, calc(-50% - ${y * screen}px), 0) scale(${k})`;
}

export function Entry({ layout, row, motion, gate, selection, startTrigger, poster, reduced }: Props) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { lane, style, note, inset, pitch, em, tracking, bold, right, gap } = layout;
  const { type, weight, noteTracking, paired, dated } = layout;
  const { index, item, head, tail, intro, detail, year } = row;
  const lite = "litepaper" in item;
  const band = style === "reverse";
  const expanded = style === "expand";
  const padding = style === "splice" ? 0 : gap;
  const overPaper = useRef(false);
  const sub = style === "counter" || expanded || style === "point";
  const group = useRef<Group>(null);
  const title = useRef<Group>(null);
  const end = useRef<Group>(null);
  const still = useRef<Group>(null);
  const copy = useRef<Group>(null);
  const aside = useRef<Group>(null);
  const line = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const suffix = useRef<HTMLSpanElement>(null);
  const tag = useRef<HTMLElement>(null);
  const info = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);
  const mask = useRef<MeshBasicMaterial>(null);
  const letters = useRef<{ strokeWidth: number }>(null);
  const continuation = useRef<{ strokeWidth: number }>(null);
  const mainInk = useRef<MeshBasicMaterial>(null);
  const tailInk = useRef<MeshBasicMaterial>(null);
  const noteInk = useRef<MeshBasicMaterial>(null);
  const lineInk = useRef<MeshBasicMaterial>(null);
  const dateInk = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    for (const ref of [mainInk, tailInk, noteInk, lineInk, dateInk, mask]) {
      ref.current?.color.set(hex);
    }
  }, []));
  const shader = useMemo(() => band ? invertOnBand(motion.band) : applyCurlShader, [motion, band]);
  const prism = useMemo(() => style === "point" ? titlePrism(em * unit) : null, [style, em, unit]);
  const last = useRef({ value: -1, before: -1, growth: -1, layout });
  const noteSize = style === "counter" && !layout.body ? note * .875 : note;

  useFrame((_, dt) => {
    if (!gate.current.visible || !copy.current || !group.current || !title.current || !hit.current) return;
    copy.current.visible = shown.current || selection.current.focused;
    const value = motion.heights[index];
    const before = motion.before[index];
    const light = mainInk.current && mainInk.current.color.r < .5;
    const inactive = layout.body && !band ? L.body.inactive : type?.inactive ?? L[style].inactive;
    const lightInk = layout.body ? Math.max(inactive, L.body.inactiveLight)
      : type?.section ? INDEX_TYPE.inkOnPaper : type ? INDEX_TYPE.lightInk : Math.sqrt(inactive);
    const alpha = MathUtils.lerp(light ? lightInk : inactive, 1, value);
    if (mainInk.current) mainInk.current.opacity = alpha;
    if (tailInk.current) tailInk.current.opacity = alpha;
    if (noteInk.current) noteInk.current.opacity = light || band ? .98 : .69 + .31 * value;
    if (dateInk.current && dated && !band) {
      dateInk.current.opacity = light ? MathUtils.lerp(INDEX_TYPE.dateInk, 1, value) : alpha;
    }
    if (prism) {
      prism.sweep.value.setY(selection.current.active === index ? (row.length + 3) * motion.shine - 1.5 : -2);
    }
    const old = last.current;
    let growth = value;
    if (!layout.body && expanded && lite && old.growth >= 0 && value > old.growth && !selection.current.focused) {
      if (overPaper.current) growth = old.growth;
      else if (!reduced && value - old.growth > L.snap) growth = Math.min(value, MathUtils.damp(old.growth, 1, L.ease, dt));
    }
    if (old.value === value && old.before === before && old.layout === layout && old.growth === growth) return;
    last.current = { value, before, growth, layout };
    const { height, y, lift, size, width, extraX, extraY } = indexRow(layout, row, value, before, growth);
    group.current.position.y = -y * unit;
    title.current.position.y = lift * unit;
    title.current.scale.setScalar(size / em);
    const thin = (1 - value) * em * unit * L.thin;
    if (letters.current) letters.current.strokeWidth = bold ? thin : 0;
    if (continuation.current) continuation.current.strokeWidth = bold ? thin : 0;
    if (end.current) end.current.position.x = (width - row.end * em) * unit;
    if (still.current) {
      still.current.visible = value > .02;
      still.current.scale.set(value, Math.sqrt(value), 1);
      still.current.position.x = (row.start + (L.splice.space + L.splice.cap / 2) * value) * em * unit;
    }
    if (aside.current) aside.current.position.set(extraX * unit, extraY * unit, 0);
    hit.current.style.setProperty("--row-height", height * screen + "px");
    if (name.current) name.current.style.transform = place(inset, lift, size / em);
    if (suffix.current) suffix.current.style.transform = place(width - row.end * em, 0);
    if (tag.current) {
      tag.current.style.transform = place(extraX - (lite ? padding / 2 : 0), expanded ? 0 : extraY);
      if (expanded) tag.current.style.paddingBottom = 2 * extraY * screen + "px";
    }
    if (line.current) {
      const t = style === "counter" ? .79 + .21 * value : value * value;
      const offset = layout.captionOffset;
      line.current.visible = t > .01;
      line.current.position.y = -(offset + (1 - t) * noteSize * .5) * unit;
      if (lineInk.current) lineInk.current.opacity = t;
      if (dateInk.current && !dated) dateInk.current.opacity = t;
      if (info.current) {
        info.current.hidden = !line.current.visible;
        info.current.style.transform = place(inset, -offset);
      }
    }
  }, -.5);

  const text = {
    font: FONTS.karlaLight, fontSize: noteSize * unit, anchorX: "left", anchorY: "middle",
    letterSpacing: noteTracking, glyphGeometryDetail: CONFIG.detailsCurl.GLYPH_DETAIL,
    outlineWidth: band || layout.body ? 0 : noteSize * unit * L.labelInk, outlineColor: color,
    renderOrder: 1,
  } as const;
  const heading = {
    ...text, font: type?.font ?? (bold ? FONTS.karlaExtraBold : FONTS.karlaLight), fontSize: em * unit, letterSpacing: tracking,
    outlineWidth: 0, strokeOpacity: 0,
  };
  const ink = { color, ...flat, onBeforeCompile: shader };
  const span = band ? lane : (row.length + row.spread) * em + row.extra;
  const start = band ? 0 : inset;
  const mirror = { top: "50%", left: 0, position: "absolute", transformOrigin: "0 50%" } as const;
  const label = { ...mirror, fontWeight: 300, fontSize: noteSize * screen, letterSpacing: noteTracking + "em" };
  const linkStyle = { color: "transparent", whiteSpace: "nowrap", lineHeight: 1 } as const;
  return (
    <group ref={group} position={[0, -index * pitch * unit, 0]}>
      <group ref={copy} key={style} visible={false}>
        {dated && (
          <Text {...text} anchorX="right" position={[right * unit, 0, 0]}>
            {year}
            <meshBasicMaterial ref={dateInk} {...ink} />
          </Text>
        )}
        <group ref={title} position={[inset * unit, 0, 0]}>
          <Text ref={letters} {...heading}>
            {head}
            <meshBasicMaterial ref={mainInk} {...ink} onBeforeCompile={prism?.compile ?? shader} />
          </Text>
          {tail && (
            <>
              <group ref={still}>
                {poster && (
                  <mesh renderOrder={1}>
                    <planeGeometry args={[em * unit * L.splice.cap, em * unit * L.splice.height]} />
                    <meshBasicMaterial {...flat} toneMapped={false} map={poster} onBeforeCompile={spliceMask} />
                  </mesh>
                )}
              </group>
              <group ref={end}>
                <Text {...heading} ref={continuation}>
                  {tail}
                  <meshBasicMaterial ref={tailInk} {...ink} />
                </Text>
              </group>
            </>
          )}
        </group>
        {intro && (
          <group ref={aside}>
            <Text {...text}>
              {intro}
              <meshBasicMaterial ref={noteInk} {...ink} />
            </Text>
          </group>
        )}
        {sub && (
          <group ref={line}>
            <Text {...text} position={[inset * unit, 0, 0]}>
              {detail}
              <meshBasicMaterial ref={lineInk} {...ink} />
            </Text>
            {style !== "counter" && !paired && !dated && (
              <Text {...text} anchorX="right" position={[right * unit, 0, 0]}>
                {year}
                <meshBasicMaterial ref={dateInk} {...ink} />
              </Text>
            )}
          </group>
        )}
      </group>
      <CurlRevealBlock bounds={{ minX: start * unit, maxX: (start + span) * unit, minY: -em * unit * .55, maxY: em * unit * .55 }}
        color={color} cornerRadius={CONFIG.detailsReveal.BLOCK_RADIUS_PX * unit} direction="leftToRight"
        delay={CONFIG.detailsTimings.BODY_DELAY + index * CONFIG.detailsTimings.BODY_STAGGER_STEP}
        duration={CONFIG.detailsLayout.PROJECT_WIPE_DURATION} startTrigger={startTrigger}
        renderOrder={2} materialRef={mask} onHalfway={() => { shown.current = true; }} />
      <ProjectTarget group={group} hit={hit} gate={gate} selection={selection} index={index} span={lane} design={style}
        className="relative pointer-events-auto font-karla text-transparent"
        style={{ width: lane * screen, height: `var(--row-height, ${pitch * screen}px)` }}>
        <a data-featured-project={item.slug} className="scene-focus absolute inset-0 cursor-pointer"
          style={linkStyle} href={item.link} target="_blank" rel="noopener noreferrer">
          <span ref={name} style={{ ...mirror, fontFamily: type?.family, fontWeight: weight, fontSize: em * screen, letterSpacing: tracking + "em" }}>
            {head}{tail && <span ref={suffix} style={mirror}>{item.title.slice(head.length).startsWith(" ") && <span className="sr-only"> </span>}{tail}</span>}
          </span>
          {intro && !lite && <span ref={node => { tag.current = node; }} style={label}>{intro}</span>}
          {dated && (type || layout.body) && <span style={{ ...label, left: "auto", right: (lane - right) * screen, transform: "translateY(-50%)" }}>{year}</span>}
          {sub && <span ref={info} style={{ ...label, pointerEvents: "none" }}>{detail}</span>}
        </a>
        {lite && (
          <a ref={node => { tag.current = node; }} className="scene-focus cursor-pointer flex items-center justify-center"
            onPointerEnter={() => { overPaper.current = true; }} onPointerLeave={() => { overPaper.current = false; }}
            style={{ ...linkStyle, ...label, height: expanded ? "100%" : Math.max(28, noteSize * 2 * screen), width: (row.extra - gap + padding) * screen }}
            aria-label={item.title + " " + projectCaptions[item.slug]} href={item.litepaper} target="_blank" rel="noopener noreferrer">
            {intro}
          </a>
        )}
      </ProjectTarget>
    </group>
  );
}
