import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useMemo, useRef } from "react";
import { Vector2, Vector3, type Group, type MeshBasicMaterial } from "three";
import { CONFIG, FONTS } from "@/config/constants";
import { INDEX as L } from "@/config/studyLists";
import { useHeroLayout } from "@/context/HeroLayoutContext";
import { useSweptColor } from "@/context/ThemeContext";
import { applyCurlShader } from "@/lib/detailsCurl";
import { roundedCurlShader } from "@/lib/revealBlockShader";
import type { ProjectionState } from "../Projection/types";
import type { IndexLayout } from "./layout";
import { prismDot } from "./materials";
import type { ListMotion } from "./motion";

interface Props extends ProjectionState {
  motion: ListMotion;
  layout: IndexLayout;
}

export function Marker({ layout, motion, gate }: Props) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { style, lane, pitch, inset } = layout;
  const band = style === "reverse";
  const height = band ? pitch * L.reverse.height : layout.body ? layout.em * L.body.dot : pitch * L.point.diameter;
  const width = band ? lane : height;
  const x = band ? lane / 2 : (inset - height) / 2;
  const shader = useMemo(() => band ? roundedCurlShader({ value: new Vector2(height / width / 2, .5) }) : prismDot,
    [band, height, width]);
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const point = useRef(new Vector3());
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    material.current?.color.set(hex);
  }, []));

  useFrame(() => {
    const node = group.current;
    if (!gate.current.visible || !node) return;
    node.position.y = -(motion.cursor - (band || layout.body ? 0 : L.point.lift)) * pitch * unit;
    if (band) {
      const center = node.getWorldPosition(point.current);
      motion.band.value.set(center.x, center.y, width * unit / 2, height * unit / 2);
    }
  }, -.8);

  return (
    <group ref={group} position={[x * unit, 0, 0]}>
      <mesh>
        <planeGeometry args={[width * unit, height * unit, 1, CONFIG.detailsReveal.BLOCK_SEGMENTS]} />
        <meshBasicMaterial ref={material} color={color} transparent depthWrite={false} onBeforeCompile={shader} />
      </mesh>
    </group>
  );
}

export function Digit({ layout, motion, gate, index }: Props & { index: number }) {
  const { pxTo3DWidth: unit } = useHeroLayout();
  const { digit, inset, gap, pitch, data, tracking } = layout;
  const group = useRef<Group>(null);
  const ink = useRef<MeshBasicMaterial>(null);
  const color = useSweptColor("textPrimary", group, useCallback((hex: string) => {
    ink.current?.color.set(hex);
  }, []));

  useFrame(() => {
    const node = group.current;
    if (!gate.current.visible || !node || !ink.current) return;
    const distance = index - motion.cursor;
    const t = motion.heights[index];
    node.visible = t > .001;
    node.position.y = -(pitch * motion.cursor + Math.sign(distance) * (1 - t) * digit * .82) * unit;
    ink.current.opacity = t * t * (3 - 2 * t);
  }, -.8);

  return (
    <group ref={group} position={[(inset - 2 * gap) * unit / 2, 0, 0]}>
      <Text font={layout.body ? FONTS.karlaLight : FONTS.karlaExtraBold} fontSize={digit * unit} letterSpacing={tracking}
        glyphGeometryDetail={CONFIG.detailsCurl.GLYPH_DETAIL} anchorX="center" anchorY="middle">
        {data[index].number}
        <meshBasicMaterial ref={ink} color={color} transparent depthWrite={false} onBeforeCompile={applyCurlShader} />
      </Text>
    </group>
  );
}
