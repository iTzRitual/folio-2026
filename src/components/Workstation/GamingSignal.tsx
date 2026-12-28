import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef, type RefObject } from "react";
import {
  CanvasTexture, MathUtils, NearestFilter, SRGBColorSpace, Vector2,
  type BufferGeometry, type Mesh, type MeshBasicMaterial,
} from "three";
import { CONFIG } from "@/config/constants";
import type { CRTDisplayHandle } from "../CRTDisplay";
import { useGamingController } from "./Gaming";
import { projectGlass } from "./gamingGlass";

const timing = CONFIG.gaming;
const aspect = CONFIG.workstation.PLANE_ASPECT;

function release(mesh: Mesh<BufferGeometry, MeshBasicMaterial>) {
  mesh.visible = false;
  mesh.material.map?.dispose();
  mesh.material.map = null;
}

type Props = {
  geometry: BufferGeometry;
  glass: RefObject<Mesh | null>;
  display: RefObject<CRTDisplayHandle | null>;
};

export function GamingSignal({ geometry, glass, display }: Props) {
  const gaming = useGamingController();
  const screen = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null!);
  const matte = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null!);
  useLayoutEffect(() => {
    const mesh = screen.current;
    return () => release(mesh);
  }, []);

  useFrame(() => {
    const run = gaming.session;
    gaming.refreshEntry();
    const light = display.current?.emission;
    if (run?.onTV) light?.setHex(timing.PHOSPHOR_LIGHT).multiplyScalar(MathUtils.smoothstep(run.progress, 0, .45));
    else if (light?.g) light.setScalar(0);
    const mesh = screen.current;
    const material = mesh.material;
    if (!run || gaming.phase === "playing" || gaming.phase === "paused") {
      matte.current.visible = !!run?.onTV;
      matte.current.material.opacity = 1;
      release(mesh);
      return;
    }
    const { canvas, game, progress, reduced, onTV } = run;
    const changed = !game && gaming.phase === "opening" && run.boot(progress, reduced);
    const { width, height } = canvas;
    const previous = material.map;
    if (previous?.image !== canvas || previous.userData.width !== width || previous.userData.height !== height) {
      release(mesh);
      const texture = new CanvasTexture(canvas);
      texture.userData = { width, height };
      texture.colorSpace = SRGBColorSpace;
      texture.magFilter = texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
      material.map = texture;
      material.needsUpdate = true;
    } else if (changed) {
      previous.needsUpdate = true;
    }
    mesh.visible = true;
    const fit = game && !onTV ? width / height / aspect : 1;
    mesh.scale.set(Math.min(1, fit), Math.min(1, 1 / fit), 1);
    material.opacity = MathUtils.smoothstep(progress, 0, game || reduced ? 1 : timing.TERMINAL_VISIBLE);
    matte.current.visible = !!game && !onTV;
    matte.current.material.opacity = material.opacity;
    if (!onTV) gaming.showScreen(MathUtils.smoothstep(progress, reduced ? 0 : timing.HANDOFF_START, 1));
  }, .65);

  useFrame(({ size, gl, camera }) => {
    const run = gaming.session;
    if (!run || !glass.current?.parent?.visible) return;
    const container = gl.domElement.parentElement;
    if (container && (Math.abs(container.clientWidth - size.width) > 1 || Math.abs(container.clientHeight - size.height) > 1)) return;
    if (run.onTV && run.progress === 1 && gaming.phase !== "closing" && (!run.mesh || run.game)) {
      if (!display.current) return;
      const scale = display.current.rasterScale(new Vector2());
      const frame = projectGlass(glass.current, camera, size.width, size.height, scale);
      if (!frame) return;
      gaming.project(frame.mesh, frame.left, frame.top, frame.width, frame.height);
    }
    if (!screen.current.visible) return;
    if (run.onTV && gaming.phase === "closing") gaming.showScreen(0);
    gaming.presented();
    if (!gaming.session || (!run.onTV && gaming.phase === "loading")) {
      matte.current.visible = false;
      release(screen.current);
    }
  }, 2);

  return <>
    <mesh ref={matte} geometry={geometry} renderOrder={97} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial color="#010702" transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
    <mesh ref={screen} geometry={geometry} renderOrder={98} visible={false} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  </>;
}
