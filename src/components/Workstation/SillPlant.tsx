import { useEffect, useMemo } from "react";
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Vector2 } from "three";
import { CONFIG } from "@/config/constants";

const plant = CONFIG.workstation.SILL_PLANT;
const profile = plant.pot.map(([r, h]) => new Vector2(r, h));
const ignore = () => null;

function foliage() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rows = 15;
  const ribs = [-1, -.62, -.08, 0, .08, .62, 1];
  const base = new Color(plant.root);
  const blade = new Color();
  const color = new Color();
  for (const [index, [reach, height, droop, width]] of plant.leaves.entries()) {
    const angle = index * 2.4;
    const dx = Math.sin(angle), dz = Math.cos(angle);
    const start = positions.length / 3;
    blade.set(plant.palette[index % plant.palette.length]);
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const length = .006 + reach * (.32 * t + .68 * t * t);
      const y = .085 + height * t - droop * t ** 3;
      const span = width * (.018 + Math.sin(Math.PI * t ** .88) ** .78);
      for (const [col, rib] of ribs.entries()) {
        const across = span * rib;
        const bend = span * (.26 * Math.abs(rib) + .21 * rib * Math.sin(angle + t * 3));
        positions.push(dx * (length - bend) + dz * across, y + bend * t, dz * (length - bend) - dx * across);
        color.copy(base).lerp(blade, Math.sin(t * 1.53)).multiplyScalar(rib === 0 ? 1.48 : 1 - .16 * rib);
        colors.push(color.r, color.g, color.b);
        if (!row || !col) continue;
        const i = start + row * ribs.length + col;
        const prev = i - ribs.length;
        indices.push(prev - 1, i - 1, i, prev - 1, i, prev);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function SillPlant({ position }: { position: [number, number, number] }) {
  const leaves = useMemo(() => foliage(), []);
  useEffect(() => () => leaves.dispose(), [leaves]);
  return <group name="WindowsillPlant" position={position}>
    <mesh raycast={ignore}>
      <latheGeometry args={[profile, 40]} />
      <meshStandardMaterial name="Terracotta" color={plant.clay} roughness={.8} envMapIntensity={.2} />
    </mesh>
    <mesh position={[0, .084, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={ignore}>
      <circleGeometry args={[.049, 40]} />
      <meshStandardMaterial color="#33241b" roughness={1} envMapIntensity={.05} />
    </mesh>
    <mesh geometry={leaves} raycast={ignore}>
      <meshStandardMaterial name="Foliage" vertexColors side={DoubleSide} roughness={.536} envMapIntensity={.25} />
    </mesh>
  </group>;
}
