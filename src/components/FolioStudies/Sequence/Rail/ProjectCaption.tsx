import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type Ref } from "react";
import { MathUtils, Mesh, type Group, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { RAIL } from "@/config/studyRail";
import { useWorkVariant } from "@/context/WorkPreviewContext";
import { useFontsReady } from "@/hooks/useFontsReady";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useSweptColor } from "@/context/ThemeContext";
import { measureProjectCaptions, type DetailsLayout } from "@/lib/detailsLayout";
import { projectProjection } from "@/lib/projectGallery";
import { reel } from "./materials";

type Captions = NonNullable<DetailsLayout["projectStage"]["captions"]>;
const tracking = CONFIG.detailsLayout.LETTER_SPACING;

export function useProjectCaptions(base: Captions | undefined, em: number, vertical = false) {
  const variant = useWorkVariant();
  const ready = useFontsReady();
  return useMemo(() => {
    if (!base || variant === "B") return undefined;
    if (variant === "D" || variant === "E") {
      return measureProjectCaptions(em, ready, base.measure, variant === "D" ? "contribution" : "credit", vertical);
    }
    return base;
  }, [base, variant, ready, em, vertical]);
}

export function ProjectCaption({ captions, index, height, ink, motion }: {
  captions: Captions; index: number; height: number; ink: MeshBasicMaterial["onBeforeCompile"];
  motion: { readonly active: number };
}) {
  const group = useRef<Group>(null);
  const variant = useWorkVariant();
  const reduced = usePrefersReducedMotion();
  const held = useRef(0);
  const opacity = useRef(variant === "C" ? 0 : 1);
  useFrame((_, dt) => {
    if (!group.current) return;
    if (variant !== "C" && opacity.current === 1) return;
    const c = RAIL.captions;
    const active = motion.active === index;
    held.current = active ? held.current + dt : 0;
    const target = variant !== "C" || (active && (reduced || held.current >= c.focusDelay)) ? 1 : 0;
    const alpha = reduced || variant !== "C" ? target : MathUtils.damp(opacity.current, target, target ? c.focusIn : c.focusOut, dt);
    opacity.current = Math.abs(alpha - target) < .001 ? target : alpha;
    for (const child of group.current.children) {
      if (child instanceof Mesh) child.material.opacity = opacity.current;
    }
  });
  const color = useSweptColor("textBody", group, hex => {
    group.current?.traverse(child => {
      if ("material" in child) (child.material as MeshBasicMaterial).color?.set(hex);
    });
  });
  const { size, lineHeight, offset, rows } = captions;
  return (
    <group ref={group}>
      {rows[index].lines.map((line, i) => (
        <Text key={i} font={FONTS.karlaLight} anchorX={-rows[index].inset / height} anchorY={(offset + i * lineHeight) / height}
          fontSize={size / height} lineHeight={lineHeight / size} letterSpacing={tracking}
          frustumCulled={false} raycast={() => null} glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
          {line}
          <meshBasicMaterial key={height} color={color} opacity={variant === "C" ? 0 : 1} transparent depthWrite={false} onBeforeCompile={ink} />
        </Text>
      ))}
    </group>
  );
}

export function CaptionMirrors({ captions, ref }: { captions: Captions; ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="absolute left-0 top-0 pointer-events-none whitespace-nowrap"
      style={{ fontSize: captions.size * projectProjection, lineHeight: captions.lineHeight / captions.size, letterSpacing: tracking + "em" }}>
      {reel.map(({ project }, i) => (
        <span key={project.slug} id={"project-caption-" + project.slug} data-project-caption={project.slug}
          className="absolute left-0 top-0 origin-top-left" hidden>
          {captions.rows[i].lines.map((line, j) => <span className="block" key={j}>{j ? " " : ""}{line}</span>)}
        </span>
      ))}
    </div>
  );
}
