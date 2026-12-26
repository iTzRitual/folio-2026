import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Vector3, type PlaneGeometry, type ShaderMaterial } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { SkateAudio } from "@/lib/skate/audio";
import { SkateCamera } from "@/lib/skate/camera";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { SkateSession } from "@/lib/skate/session";
import { WorkstationAsset } from "../WorkstationAsset";
import { SkateHud } from "./Hud";
import { Sparks } from "./Sparks";
import { SkatePark } from "./Park";

const { dropDuration } = SKATE.presentation;
const origin = (): [number, number] => [0, 0];
const scale = BOARD_LENGTH / CONFIG.workstation.SKATEBOARD_SIZE.length;
const up = new Vector3(0, 1, 0);
const hidden = ["Mouse", "MousePad", "Controller", "Shadow_pad", "Shadow_desk"];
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

function Board({ run }: { run: SkateSession }) {
  const deck = useRef<Group>(null);
  useLayoutEffect(() => {
    deck.current?.traverse(object => {
      if (!(object instanceof Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!(material instanceof MeshStandardMaterial)) continue;
        if (material.name.startsWith("Wheels |")) material.emissive.set("#829f23");
        if (material.name.startsWith("Seven-ply maple")) material.emissive.set("#ebd29c");
        if (material.name === "Charcoal griptape") material.emissive.set("#262938");
        if (material.name.startsWith("Nervous |")) {
          material.emissiveMap = material.map;
          material.emissive.set("#bfcaff");
        }
      }
    });
  }, []);
  const shadow = useRef<Mesh<PlaneGeometry, ShaderMaterial>>(null);
  const uniforms = useMemo(() => ({ strength: { value: 0 } }), []);
  useFrame(() => {
    if (!deck.current || !shadow.current) return;
    const { x, y, z, pitch, roll, yaw, ground, charge } = run.game.board;
    const t = MathUtils.clamp((run.time.current / dropDuration - .34) / .56, 0, 1);
    const settle = MathUtils.clamp((run.time.current / dropDuration - .9) * 10, 0, 1);
    const fall = .47 * (1 - t * t) + .012 * Math.sin(settle * Math.PI);
    const board = deck.current;
    board.visible = t > 0;
    board.position.set(x, y + .079 * scale + fall + charge * .002, z);
    board.rotation.set(roll + (1 - t) * Math.PI * 2, yaw, pitch + (1 - t) * .44, "YZX");
    const distance = Math.max(0, y - ground + fall);
    const shade = shadow.current;
    shade.position.set(x, ground + .00065, z);
    const sample = run.game.park.groundHeight;
    const slope = Math.atan2(sample(x + .002, z) - sample(x - .002, z), .004);
    shade.rotation.set(-Math.PI / 2, yaw, Math.abs(slope) < 1.2 ? slope : 0, "ZYX");
    shade.scale.setScalar(1 + Math.min(.85, distance * 10));
    shade.material.uniforms.strength.value = .88 / (1 + distance * 38);
  }, .62);

  return <>
    <group ref={deck} name="FingerboardDeck">
      <group rotation={[Math.PI / 2, Math.PI / 2, 0, "YXZ"]} scale={scale}>
        <WorkstationAsset url={CONFIG.workstation.SKATEBOARD_MODEL_URL} />
        {[-.18, -.14, .21].map(y => <mesh key={y} position={[0, y, -.006]}>
          <boxGeometry args={[.188, y > 0 ? .046 : .019, .002]} />
          <meshBasicMaterial color={y > 0 ? "#d7ff40" : "#f4f4eb"} toneMapped={false} />
        </mesh>)}
      </group>
    </group>
    <mesh ref={shadow} renderOrder={3}>
      <planeGeometry args={[BOARD_LENGTH * 1.35, BOARD_LENGTH * .66]} />
      <shaderMaterial {...contact} transparent depthWrite={false} uniforms={uniforms} />
    </mesh>
  </>;
}

export function Session({ portrait, audio, close }: {
  portrait: boolean; audio?: SkateAudio; close: () => void;
}) {
  const root = useRef<Group>(null);
  const reduced = usePrefersReducedMotion();
  const run = useMemo(() => new SkateSession(portrait, audio), [portrait, audio]);
  const rig = useMemo(() => ({
    lens: new SkateCamera(), eye: new Vector3(), focus: new Vector3(),
    orientation: new Quaternion(), matrix: new Matrix4(),
  }), []);

  useLayoutEffect(() => {
    const room = root.current?.parent?.parent;
    const props = hidden.map(name => room?.getObjectByName(name)).filter(object => object?.visible);
    props.forEach(object => { if (object) object.visible = false; });
    const dispose = run.bind();
    return () => {
      dispose();
      props.forEach(object => { if (object) object.visible = true; });
    };
  }, [run]);

  useFrame(({ camera }, dt) => {
    const group = root.current;
    if (!group || !(camera instanceof PerspectiveCamera)) return;
    const delta = Math.min(dt, SKATE.ride.maxFrame);
    run.update(delta, reduced);
    if (run.leaving && !run.time.current) return close();
    const t = MathUtils.smootherstep(run.time.current / dropDuration, .08, 1);
    const { lens, eye, focus, orientation, matrix } = rig;
    const view = lens.update(run.game.board, run.paused ? 0 : delta, camera.aspect);
    group.updateWorldMatrix(true, false);
    eye.copy(view.position).applyMatrix4(group.matrixWorld);
    focus.copy(view.target).applyMatrix4(group.matrixWorld);
    orientation.setFromRotationMatrix(matrix.lookAt(eye, focus, up));
    camera.position.lerp(eye, t);
    camera.quaternion.slerp(orientation, t);
    camera.zoom = MathUtils.lerp(camera.zoom, Math.tan(camera.fov * Math.PI / 360) / Math.tan(view.fov * Math.PI / 360), t);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, .6);

  return <group ref={root}>
    <SkatePark park={run.game.park} time={run.time} />
    <Board run={run} />
    {!reduced && <Sparks run={run} />}
    <Html calculatePosition={origin} onOcclude={() => {}} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
      <SkateHud run={run} />
    </Html>
  </group>;
}
