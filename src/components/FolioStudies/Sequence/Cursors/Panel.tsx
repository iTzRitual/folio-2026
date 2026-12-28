import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { CURSORS } from "@/config/studyCursors";
import { useSweptColor } from "@/context/ThemeContext";
import { projectsData } from "@/data/content";
import { applyCurlShader } from "@/lib/detailsCurl";
import { projectProjection } from "@/lib/projectGallery";
import { ProjectTarget } from "../../Projection/ProjectTarget";
import type { ProjectionState } from "../../Projection/types";
import type { Gesture } from "./motion";
import { type createSurface, panelFragment, panelVertex } from "./surface";

type Props = Pick<ProjectionState, "gate" | "selection"> & {
  index: number;
  em: number;
  gesture: Gesture;
  uniforms: ReturnType<typeof createSurface>["sheets"][number];
};

export function Panel({ index, em, gesture, uniforms, selection, gate }: Props) {
  const group = useRef<Group>(null);
  const hit = useRef<HTMLDivElement>(null);
  const size = useRef({ width: 0, height: 0 });
  const plate = useRef<Mesh>(null);
  const label = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", label, useCallback((hex: string) => {
    ink.current?.color.set(hex);
  }, []));
  const item = projectsData[index];
  const { radius, foot, caption } = CURSORS.layout;
  const tracking = CONFIG.detailsLayout.LETTER_SPACING;
  const fontSize = em * caption;

  useFrame(() => {
    if (!group.current || !plate.current || !ink.current || !label.current || !gate.current.visible) return;
    const panel = gesture.panels[index];
    const { width, height, y, left } = panel;
    group.current.position.set(left + width / 2, y, 0);
    plate.current.visible = !!uniforms.uPoster.value;
    plate.current.scale.set(width + em, height + em, 1);
    label.current.visible = panel.caption > 0;
    label.current.position.set(-width / 2, -height / 2 - em * (foot + .34 * (1 - panel.caption)), 0);
    ink.current.opacity = panel.caption;
    if (hit.current && (size.current.width !== width || size.current.height !== height)) {
      hit.current.style.width = width * projectProjection + "px";
      hit.current.style.height = height * projectProjection + "px";
      size.current.width = width;
      size.current.height = height;
    }
  }, -.5);

  return (
    <group ref={group}>
      <mesh ref={plate} raycast={() => null}>
        <planeGeometry />
        <shaderMaterial uniforms={uniforms} vertexShader={panelVertex} fragmentShader={panelFragment}
          toneMapped={false} transparent depthWrite={false} />
      </mesh>
      <group ref={label} visible={false}>
        <Text font={FONTS.karlaLight} anchorX="left" anchorY="middle" fontSize={fontSize}
          letterSpacing={tracking} glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL}>
          {item.title}
          <meshBasicMaterial ref={ink} color={color} transparent depthWrite={false} onBeforeCompile={applyCurlShader} />
        </Text>
      </group>
      <ProjectTarget design="cursors" gate={gate} selection={selection} index={index} group={group} hit={hit} span={0}
        horizontal className="relative pointer-events-auto font-karla font-light text-transparent"
        style={{ fontSize: fontSize * projectProjection, lineHeight: 1, letterSpacing: tracking + "em" }}>
        <a data-featured-project={item.slug} className="scene-focus group absolute inset-0 cursor-pointer"
          style={{ color: "transparent", borderRadius: radius * em * projectProjection }}
          href={item.link} target="_blank" rel="noopener noreferrer">
          <span className="sr-only group-data-[active=true]:not-sr-only group-data-[active=true]:absolute left-0 whitespace-nowrap" style={{ top: `calc(100% + ${(foot - caption / 2) * em * projectProjection}px)` }}>
            {item.title}
          </span>
        </a>
      </ProjectTarget>
    </group>
  );
}
