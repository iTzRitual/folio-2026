import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Vector3, type PlaneGeometry, type ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { axle, grade } from "@/lib/skate/ride";
import { contact as contactRamp, wheelLift } from "@/lib/skate/surface";
import type { SkateSession } from "@/lib/skate/session";
import type { CameraFeed } from "../CRTDisplay";
import { WorkstationAsset } from "../WorkstationAsset";
import { deckDissolve } from "./Dissolve";

const scale = BOARD_LENGTH / CONFIG.workstation.SKATEBOARD_SIZE.length;
const clearance = .083 * scale;
const contact = {
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform float strength;
    void main() {
      vec2 p = abs(vUv - .5) * 2.;
      float d = length(vec2(max(0., p.x - .45) * 1.8, p.y));
      gl_FragColor = vec4(.008,.01,.025, strength * (1.-smoothstep(.0,1.,d)));
    }`,
};

function groundFrame() {
  const along = new Vector3(), across = new Vector3(), normal = new Vector3();
  const matrix = new Matrix4();
  return (run: SkateSession) => {
    const { board, park } = run.game;
    const angle = board.heading;
    const slope = grade(park, board, angle);
    const camber = grade(park, board, angle + Math.PI / 2);
    along.set(Math.cos(angle), slope, -Math.sin(angle)).normalize();
    across.set(-Math.sin(angle), camber, -Math.cos(angle));
    normal.crossVectors(along, across).normalize();
    across.crossVectors(normal, along);
    return matrix.makeBasis(along, across, normal);
  };
}

export function Board({ run, reduced, feed }: { run: SkateSession; reduced: boolean; feed: CameraFeed }) {
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  const deck = useRef<Group>(null);
  const shadow = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null);
  const primed = useRef(false);
  const surface = useMemo(() => groundFrame(), []);
  const dust = useMemo(() => reduced ? null : deckDissolve(), [reduced]);
  useLayoutEffect(() => {
    if (!deck.current || !dust) return;
    primed.current = false;
    const target = gl.getRenderTarget();
    const face = gl.getActiveCubeFace();
    const mip = gl.getActiveMipmapLevel();
    try {
      gl.setRenderTarget(feed.target);
      gl.compile(dust.points, feed.camera, scene);
    } finally {
      gl.setRenderTarget(target, face, mip);
    }
    return dust.bind(deck.current);
  }, [dust, feed, gl, scene]);
  const uniforms = useMemo(() => ({ strength: { value: 0 } }), []);
  useLayoutEffect(() => {
    deck.current?.traverse(object => {
      if (!(object instanceof Mesh)) return;
      for (const material of [object.material].flat()) {
        if (!(material instanceof MeshStandardMaterial)) continue;
        if (material.name.startsWith("Wheels |")) material.emissive.set("#88942c");
        if (material.name.startsWith("Seven-ply maple")) material.emissive.set("#efe2ca");
        if (material.name === "Charcoal griptape") material.emissive.set("#202335");
        if (material.name.startsWith("Nervous |")) {
          material.emissiveMap = material.map;
          material.emissive.set("#bac4e7");
        }
      }
    });
  }, []);

  useFrame(() => {
    if (!deck.current || !shadow.current) return;
    const b = run.game.board;
    const time = run.time.current / SKATE.presentation.dropDuration;
    const t = MathUtils.clamp((time - .29) / .595, 0, 1);
    const bounce = MathUtils.clamp((time - .885) / .115, 0, 1);
    const fall = .47 * (1 - t * t) + .014 * Math.sin(bounce * Math.PI);
    const body = deck.current;
    body.visible = t > 0;
    body.rotation.set(b.roll + (1 - t) * Math.PI * 2, b.yaw, b.pitch + (1 - t) * .44, "YZX");
    body.position.set(b.x, b.y + fall + b.charge * axle * Math.sin(SKATE.ride.chargeAngle), b.z);
    if (b.mode === "fall") {
      body.position.y += clearance;
      if (!dust && b.fallTime >= b.fallEnd) body.visible = false;
    } else if (b.wallRide) body.position.z += clearance;
    else if (b.mode === "air") {
      const offset = Math.sin(b.pitch) * clearance;
      body.position.x -= Math.cos(b.yaw) * offset;
      body.position.z += Math.sin(b.yaw) * offset;
      body.position.y += Math.cos(b.pitch) * clearance;
    } else if (b.mode === "bail" || t < 1) body.position.y += clearance;
    else {
      const ramp = b.mode === "grind" ? undefined : contactRamp(run.game.park, b);
      body.translateY(clearance + (ramp ? wheelLift(ramp, b, axle) : 0));
    }

    const park = run.game.park;
    if (!park.portrait && park.wallRide(b.x, b.z))
      body.position.z += SKATE.camera.artwork.depth * MathUtils.smoothstep(b.y, SKATE.camera.artwork.from, SKATE.camera.artwork.to);
    const coverage = dust?.update(body, b, run.rebuild) ?? 1;
    if (dust && !primed.current && feed.dirty && t > 0 && !run.started && !run.leaving) {
      dust.points.visible = true;
      primed.current = true;
    }
    const distance = Math.max(0, b.y - b.ground + fall);
    const shade = shadow.current;
    shade.visible = body.visible && !b.wallRide && park.supported(b.x, b.z);
    if (!shade.visible) return;
    shade.position.set(b.x, b.ground + .0007, b.z);
    shade.quaternion.setFromRotationMatrix(surface(run));
    shade.scale.setScalar(1 + Math.min(.85, distance * 10));
    shade.material.uniforms.strength.value = .88 * coverage / (1 + distance * 34);
  }, .62);

  return <>
    <group ref={deck} name="FingerboardDeck">
      <group rotation={[Math.PI / 2, Math.PI / 2, 0, "YXZ"]} scale={scale}>
        <WorkstationAsset url={CONFIG.workstation.SKATEBOARD_MODEL_URL} />
        {[-.18, -.14, .2].map(y => <mesh key={y} position={[0, y, -.007]}>
          <boxGeometry args={[.188, y > 0 ? .058 : .019, .002]} />
          <meshBasicMaterial color={y > 0 ? "#daff48" : "#f4f4eb"} toneMapped={false} />
        </mesh>)}
      </group>
    </group>
    {dust && <primitive object={dust.points} />}
    <mesh ref={shadow} renderOrder={3}>
      <planeGeometry args={[BOARD_LENGTH * 1.35, BOARD_LENGTH * .66]} />
      <shaderMaterial {...contact} transparent depthWrite={false} uniforms={uniforms} />
    </mesh>
  </>;
}
