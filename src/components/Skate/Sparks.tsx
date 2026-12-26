import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, type LineSegments } from "three";
import { SKATE } from "@/config/skate";
import type { SkateSession } from "@/lib/skate/session";

const { count, life, rate } = SKATE.sparks;

export function Sparks({ run }: { run: SkateSession }) {
  const lines = useRef<LineSegments>(null);
  const position = useMemo(() => new BufferAttribute(new Float32Array(count * 6), 3).setUsage(DynamicDrawUsage), []);
  const pool = useRef({
    particles: Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: life as number })),
    next: 0, carry: 0,
  });

  useFrame((_, delta) => {
    const mesh = lines.current;
    if (!mesh || run.paused) return;
    const dt = Math.min(delta, .05);
    const state = pool.current;
    const b = run.game.board;
    if (b.mode === "grind" && !run.leaving) {
      const speed = Math.hypot(b.vx, b.vz) || 1;
      const dx = b.vx / speed, dz = b.vz / speed;
      state.carry += dt * rate;
      while (state.carry >= 1) {
        const p = state.particles[state.next];
        state.next = (state.next + 1) % count;
        state.carry--;
        const scatter = (Math.random() - .5) * .26;
        const trail = .16 + Math.random() * .52;
        p.x = b.x - dx * .012;
        p.y = b.y + .002 - b.vy / speed * .012;
        p.z = b.z - dz * .012;
        p.vx = -b.vx * trail - dz * scatter;
        p.vy = Math.random() * .25 - b.vy * trail;
        p.vz = -b.vz * trail + dx * scatter;
        p.age = 0;
      }
    }
    const vertices = mesh.geometry.getAttribute("position");
    let i = 0;
    for (const p of state.particles) {
      if (p.age >= life || p.y < 0) continue;
      p.age += dt;
      p.vy -= SKATE.ride.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const trail = .029 * Math.max(0, 1 - p.age / life);
      vertices.setXYZ(i++, p.x, p.y, p.z);
      vertices.setXYZ(i++, p.x - p.vx * trail, p.y - p.vy * trail, p.z - p.vz * trail);
    }
    mesh.visible = i > 0;
    mesh.geometry.setDrawRange(0, i);
    if (i) vertices.needsUpdate = true;
  }, .63);

  return <lineSegments ref={lines} frustumCulled={false} renderOrder={4}>
    <bufferGeometry><primitive object={position} attach="attributes-position" /></bufferGeometry>
    <lineBasicMaterial color="#ffdc72" blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
  </lineSegments>;
}
