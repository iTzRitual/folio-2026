import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BackSide, Group, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget } from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { SkateAudio } from "@/lib/skate/audio";
import { bowlStart } from "@/lib/skate/bowl";
import { SkateCamera, type SkateShot } from "@/lib/skate/camera";
import { lessonMode } from "@/lib/skate/lesson";
import { createLessonCamera } from "@/lib/skate/lessonCamera";
import { createDeskCamera } from "@/lib/skate/overview";
import { BOARD_LENGTH, createPark } from "@/lib/skate/park";
import { tabletFactor } from "@/lib/workstationFrame";
import { SkateSession } from "@/lib/skate/session";
import { useStudioScreen } from "../Workstation/StudioRoom";
import { mistBackground } from "@/lib/studioMist";
import { SkateHud } from "./Hud";
import { createScoreboard } from "./Scoreboard";
import { Board } from "./Board";
import { Marker } from "./Marker";
import { createPointerTrail } from "./PointerTrail";
import { Sparks } from "./Sparks";
import { SkatePark } from "./Park";
import { ParkBoundary } from "./ParkBoundary";
import { preparePark } from "./preparePark";
import { occludes } from "./Sightline";

const { dropDuration } = SKATE.presentation;
const { frameRate, focusedRate, screenWidth, focusedWidth } = SKATE.camera;
const voidSize = CONFIG.workstation.STUDIO_VOID.sideEnd * 4;
const arrowOffset = BOARD_LENGTH / 2 + .013;
const aspect = CONFIG.workstation.PLANE_ASPECT;
const origin = (): [number, number] => [0, 0];
const up = new Vector3(0, 1, 0);

function cameraRig(run: SkateSession) {
  const lens = new SkateCamera(run.game.park);
  const target = new WebGLRenderTarget(screenWidth, Math.round(screenWidth / aspect));
  const hud = createScoreboard();
  const desk = createDeskCamera();
  const coach = createLessonCamera();
  let reducedMotion = false;
  const sceneMatrix = new Matrix4();
  const feed = {
    target, camera: new PerspectiveCamera(55, aspect, .012, 500), dirty: true, signal: run.signal,
    hud: hud.texture, replay: hud.replay,
    get meter() { return run.meter; },
    get stamp() { return hud.stamp; },
    get focused() { return run.focused; },
    frameDesk(view: PerspectiveCamera, handheldFocus: number) {
      desk.frame(view, sceneMatrix, run.time.current / dropDuration, handheldFocus, reducedMotion);
      coach.frame(view, sceneMatrix, run.lesson, run.started && !run.leaving, reducedMotion);
    },
  };
  const eye = new Vector3(), focus = new Vector3();
  const matrix = new Matrix4();
  const center = new Vector3(), front = new Vector3(), localEye = new Vector3();
  let interval = 0;
  let resets = 0;
  let idle = 0;
  let crouch = 0;
  const last = new Vector3();

  function pose(camera: PerspectiveCamera, shot: SkateShot, world: Matrix4) {
    eye.copy(shot.position).applyMatrix4(world);
    focus.copy(shot.target).applyMatrix4(world);
    camera.position.copy(eye);
    camera.quaternion.setFromRotationMatrix(matrix.lookAt(eye, focus, up));
    const zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(shot.fov * Math.PI / 360);
    const units = Math.hypot(world.elements[0], world.elements[1], world.elements[2]);
    camera.near = units * SKATE.camera.clip;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  return {
    feed,
    restoreLens: coach.release,
    update(camera: PerspectiveCamera, root: Group, dt: number, reduced: boolean) {
      const { game: { board: b }, focused, pointer } = run;
      reducedMotion = reduced;
      coach.update(dt);
      desk.update(b, dt, resets !== run.resets);
      hud.update(run, dt);
      const width = focused ? focusedWidth : screenWidth;
      if (target.width !== width) {
        target.setSize(width, Math.round(width / aspect));
        feed.dirty = true;
      }
      if (resets !== run.resets) {
        resets = run.resets;
        lens.reset();
        feed.dirty = true;
      }
      lens.update(b, dt);
      root.updateWorldMatrix(true, false);
      if (!sceneMatrix.equals(root.matrixWorld)) feed.dirty = true;
      const world = sceneMatrix.copy(root.matrixWorld);
      const period = 1 / (focused ? focusedRate : frameRate);
      interval += dt;
      const moving = !run.started || run.rebuild.remaining > 0 || b.mode !== "ride" || b.charge || b.speed || b.boost > .005 ||
        b.heading !== last.x || b.pitch !== last.y || b.roll !== last.z || b.crouch !== crouch;
      crouch = b.crouch;
      idle = moving ? 0 : idle + dt;
      last.set(b.heading, b.pitch, b.roll);
      if ((interval >= period && idle < .8) || feed.dirty) {
        interval %= period;
        feed.camera.layers.mask = camera.layers.mask;
        pose(feed.camera, lens.chase, world);
        feed.dirty = true;
      }
      if (run.gauge && run.game.balancing) {
        const { position } = run.game.balance;
        run.gauge.style.setProperty("--lean", (position * 45).toFixed(1) + "px");
        run.gauge.setAttribute("aria-valuenow", String(Math.round(position * 100)));
        run.gauge.toggleAttribute("data-warning", Math.abs(position) >= SKATE.balance.warning);
      }
      if (!pointer || focused || !run.started) return;
      localEye.copy(camera.position).applyMatrix4(matrix.copy(world).invert());
      const concealed = b.mode === "fall" || b.mode === "loop" || run.rebuild.remaining > SKATE.fall.rebuild / 2 ||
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

export function Session({ portrait, audio, ready, close, keyboard }: {
  portrait: boolean; keyboard: boolean; audio?: SkateAudio; ready: () => void; close: () => void;
}) {
  const root = useRef<Group>(null);
  const camera = useThree(state => state.camera);
  const renderer = useThree(state => state.gl);
  const world = useThree(state => state.scene);
  const [prepared, setPrepared] = useState(false);
  const screen = useStudioScreen();
  const reduced = usePrefersReducedMotion();
  const [run] = useState(() => {
    const park = createPark(portrait);
    const start = bowlStart(new URLSearchParams(location.search).get("line"));
    if (start) park.spawn = start;
    const session = new SkateSession(park, audio, keyboard);
    const mode = lessonMode(location);
    if (mode) session.startLesson(mode);
    return session;
  });
  const game = useSyncExternalStore(run.subscribe, run.currentGame, run.currentGame);
  const rig = useMemo(() => cameraRig(run), [run]);
  const trail = useMemo(() => createPointerTrail(), []);
  const tablet = useThree(state => portrait ? tabletFactor(state.size.width / state.size.height) : 0);

  useLayoutEffect(() => {
    run.game.park.setDesk(portrait, tablet);
  }, [run, portrait, tablet]);

  useLayoutEffect(() => {
    trail.prepare(renderer, camera);
    return trail.dispose;
  }, [trail, renderer, camera]);
  useFrame(({ gl, camera, size, clock }) => {
    if (!run.paused && !run.leaving) trail.render(gl, camera, size, run.signal.field, reduced, clock.elapsedTime * 1000);
  }, 2);

  useLayoutEffect(() => {
    if (!root.current) return;
    return preparePark(renderer, camera, world, root.current, rig.feed.target, () => setPrepared(true));
  }, [renderer, camera, world, rig]);

  useLayoutEffect(() => {
    if (!prepared) return;
    ready();
    return run.bind();
  }, [prepared, ready, run]);

  useLayoutEffect(() => {
    const display = screen?.current;
    return () => {
      display?.setCameraFeed(null);
      rig.restoreLens();
      rig.feed.hud.dispose();
      rig.feed.replay.texture.dispose();
      rig.feed.target.dispose();
    };
  }, [rig, screen]);

  useFrame((_, dt) => {
    if (!prepared || !root.current || !(camera instanceof PerspectiveCamera)) return;
    const delta = Math.min(dt, SKATE.ride.maxFrame);
    run.update(delta, reduced);
    if (run.leaving && !run.time.current) return close();
    rig.update(camera, root.current, run.paused ? 0 : delta, reduced);
    screen?.current?.setCameraFeed(rig.feed);
  }, .6);

  return <group ref={root} visible={prepared}>
    <mesh name="SkateVoid" position-y={voidSize / 2 + CONFIG.workstation.STUDIO_VOID.end} renderOrder={.5} raycast={() => null}>
      <boxGeometry args={[voidSize, voidSize, voidSize]} />
      <shaderMaterial {...mistBackground} side={BackSide} depthWrite={false} toneMapped={false} />
    </mesh>
    <SkatePark park={game.park} board={game.board} time={run.time} portrait={portrait} />
    <ParkBoundary run={run} feed={rig.feed} />
    <Board run={run} reduced={reduced} feed={rig.feed} />
    <Marker game={game} feed={rig.feed} />
    {!reduced && <Sparks run={run} />}
    {prepared && <Html calculatePosition={origin} onOcclude={() => {}} wrapperClass="workstation-control-overlay" zIndexRange={[6, 6]}>
      <SkateHud run={run} trail={trail} />
    </Html>}
  </group>;
}
