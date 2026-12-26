import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BackSide, Group, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { SkateAudio } from "@/lib/skate/audio";
import { SkateCamera, type SkateShot } from "@/lib/skate/camera";
import { BOARD_LENGTH } from "@/lib/skate/park";
import { SkateSession } from "@/lib/skate/session";
import { useStudioScreen } from "../Workstation/StudioRoom";
import { SkateHud } from "./Hud";
import { Board } from "./Board";
import { Sparks } from "./Sparks";
import { SkatePark } from "./Park";
import { occludes } from "./Sightline";

const { dropDuration } = SKATE.presentation;
const { frameRate, screenWidth } = SKATE.camera;
const voidSize = CONFIG.workstation.STUDIO_VOID.sideEnd * 4;
const arrowOffset = BOARD_LENGTH / 2 + .013;
const aspect = CONFIG.workstation.PLANE_ASPECT;
const origin = (): [number, number] => [0, 0];
const up = new Vector3(0, 1, 0);

function cameraRig(run: SkateSession, near: number, zoom: number) {
  const lens = new SkateCamera(run.game.park);
  const target = new WebGLRenderTarget(screenWidth, Math.round(screenWidth / aspect));
  const feed = { target, camera: new PerspectiveCamera(55, aspect, .012, 500), dirty: true, signal: run.signal };
  const eye = new Vector3(), focus = new Vector3();
  const matrix = new Matrix4();
  const center = new Vector3(), front = new Vector3(), localEye = new Vector3();
  let interval = 0;
  let previous = false;
  let resets = 0;
  let idle = 0;
  const last = new Vector3();

  function pose(camera: PerspectiveCamera, shot: SkateShot, world: Matrix4) {
    eye.copy(shot.position).applyMatrix4(world);
    focus.copy(shot.target).applyMatrix4(world);
    camera.position.copy(eye);
    camera.quaternion.setFromRotationMatrix(matrix.lookAt(eye, focus, up));
    const zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(shot.fov * Math.PI / 360);
    const units = Math.hypot(world.elements[0], world.elements[1], world.elements[2]);
    const clip = SKATE.camera.clip;
    camera.near = units * (shot === lens.overhead ? clip.overhead : clip.chase);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  return {
    feed,
    update(camera: PerspectiveCamera, root: Group, dt: number) {
      const { game: { board: b }, chasing, pointer } = run;
      if (resets !== run.resets) {
        resets = run.resets;
        lens.reset();
        feed.dirty = true;
      }
      lens.update(b, dt, camera.aspect, aspect, chasing);
      root.updateWorldMatrix(true, false);
      const world = root.matrixWorld;
      if (chasing) pose(camera, lens.chase, world);
      else if (previous) {
        camera.zoom = zoom;
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      interval += dt;
      const moving = !run.started || run.rebuild.remaining > 0 || b.mode !== "ride" || b.charge || b.speed || b.boost > .005 ||
        b.heading !== last.x || b.pitch !== last.y || b.roll !== last.z;
      idle = moving ? 0 : idle + dt;
      last.set(b.heading, b.pitch, b.roll);
      if ((interval >= 1 / frameRate && idle < .8) || previous !== chasing || feed.dirty) {
        interval %= 1 / frameRate;
        feed.camera.layers.mask = camera.layers.mask;
        pose(feed.camera, chasing ? lens.overhead : lens.chase, world);
        feed.dirty = true;
        previous = chasing;
      }
      if (!pointer || chasing || !run.started) return;
      localEye.copy(camera.position).applyMatrix4(matrix.copy(world).invert());
      const concealed = b.mode === "fall" || run.rebuild.remaining > SKATE.fall.rebuild / 2 ||
        run.game.park.walls.some(p => occludes(p, b, localEye)) ||
        run.game.park.ramps.some(p => p.kind === "bridge" && occludes(p, b, localEye));
      pointer.style.visibility = concealed ? "hidden" : "visible";
      if (concealed) return;
      center.set(b.x, b.y + .009, b.z).applyMatrix4(world).project(camera);
      front.set(b.x + Math.cos(b.heading) * arrowOffset, b.y + .009, b.z - Math.sin(b.heading) * arrowOffset).applyMatrix4(world).project(camera);
      const dx = (front.x - center.x) * camera.aspect, dy = center.y - front.y;
      pointer.style.left = (front.x + 1) * 50 + "%";
      pointer.style.top = (1 - front.y) * 50 + "%";
      pointer.style.transform = "translate(-50%, -50%) rotate(" + Math.atan2(dy, dx) + "rad)";
    },
  };
}

export function Session({ portrait, audio, close }: {
  portrait: boolean; audio?: SkateAudio; close: () => void;
}) {
  const root = useRef<Group>(null);
  const camera = useThree(state => state.camera);
  const screen = useStudioScreen();
  const reduced = usePrefersReducedMotion();
  const run = useMemo(() => new SkateSession(portrait, audio), [portrait, audio]);
  const rig = useMemo(() => cameraRig(run, camera.near, camera.zoom), [run, camera]);

  useLayoutEffect(() => {
    const display = screen?.current;
    const zoom = camera.zoom;
    const near = camera.near;
    const unbind = run.bind();
    return () => {
      unbind();
      if (camera.near !== near || camera.zoom !== zoom) {
        camera.near = near;
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      display?.setCameraFeed(null);
      rig.feed.target.dispose();
    };
  }, [run, camera, rig, screen]);

  useFrame((_, dt) => {
    if (!root.current || !(camera instanceof PerspectiveCamera)) return;
    const delta = Math.min(dt, SKATE.ride.maxFrame);
    run.update(delta, reduced);
    if (run.leaving && !run.time.current) return close();
    const time = run.time.current / dropDuration;
    rig.update(camera, root.current, run.paused ? 0 : delta);
    screen?.current?.setCameraFeed(time > .25 ? rig.feed : null);
  }, .6);

  return <group ref={root}>
    <mesh name="SkateVoid" position-y={voidSize / 2 + CONFIG.workstation.STUDIO_VOID.end} renderOrder={.5} raycast={() => null}>
      <boxGeometry args={[voidSize, voidSize, voidSize]} />
      <meshBasicMaterial color={CONFIG.workstation.STUDIO_VOID.color} side={BackSide} depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
    <SkatePark park={run.game.park} time={run.time} />
    <Board run={run} reduced={reduced} feed={rig.feed} />
    {!reduced && <Sparks run={run} />}
    <Html calculatePosition={origin} onOcclude={() => {}} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
      <SkateHud run={run} />
    </Html>
  </group>;
}
