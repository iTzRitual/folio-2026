import { Text } from "@react-three/drei";
import { useRef, type Ref } from "react";
import { type Group, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { useSweptColor } from "@/context/ThemeContext";
import type { DetailsLayout } from "@/lib/detailsLayout";
import { projectProjection } from "@/lib/projectGallery";
import { reel } from "./materials";

type Captions = NonNullable<DetailsLayout["projectStage"]["captions"]>;
const tracking = CONFIG.detailsLayout.LETTER_SPACING;

export function ProjectCaption({ captions, index, height, ink }: {
  captions: Captions; index: number; height: number; ink: MeshBasicMaterial["onBeforeCompile"];
}) {
  const group = useRef<Group>(null);
  const color = useSweptColor("textBody", group, hex => {
    group.current?.traverse(child => {
      if ("material" in child) (child.material as MeshBasicMaterial).color?.set(hex);
    });
  });
  const { size, lineHeight, offset, rows } = captions;
  return (
    <group ref={group}>
      {rows[index].lines.map((line, i) => (
        <Text key={i} font={FONTS.karlaLight} anchorX="left" anchorY={(offset + i * lineHeight) / height}
          fontSize={size / height} lineHeight={lineHeight / size} letterSpacing={tracking}
          frustumCulled={false} raycast={() => null} glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
          {line}
          <meshBasicMaterial key={height} color={color} transparent depthWrite={false} onBeforeCompile={ink} />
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
