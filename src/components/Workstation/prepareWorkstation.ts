import { Camera, Light, Mesh, Scene, WebGLRenderTarget, type Group, type Object3D, type WebGLRenderer } from "three";
import { CONFIG } from "@/config/constants";

export function scheduleWork(callback: () => void) {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(callback, { timeout: 100 });
    return () => cancelIdleCallback(id);
  }
  const id = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(id);
}

export type WorkstationPreview = (draw: () => void) => void;

export function subjectRoots(room: Group, subject: Object3D) {
  const roots: Object3D[] = subject instanceof Mesh ? [subject] : [...subject.children];
  room.traverseVisible(object => {
    if (object instanceof Light) roots.push(object);
  });
  return roots;
}

export function compilePrograms(gl: WebGLRenderer, batches: readonly Scene[], camera: Camera) {
  const programs = gl.info.programs;
  const start = programs?.length ?? 0;
  for (const batch of batches) gl.compile(batch, camera);
  const context = gl.getContext();
  const parallel = context.getExtension("KHR_parallel_shader_compile");
  if (!parallel || !programs) return () => true;
  const pending = programs.slice(start);
  const deadline = performance.now() + CONFIG.workstation.SHADER_TIMEOUT_MS;
  return () => {
    if (performance.now() >= deadline || context.isContextLost()) return true;
    while (pending.length) {
      const program = pending[pending.length - 1].program as WebGLProgram | undefined;
      if (program && !context.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return false;
      pending.pop();
    }
    return true;
  };
}

interface WarmupOptions {
  subject?: Object3D;
  portfolio?: { page: Group; portrait: Object3D; desktop: Scene };
  gl: WebGLRenderer;
  camera: Camera;
  world: Scene;
  surface: Group | null;
  progress?: (fraction: number) => void;
  complete?: () => void;
  fail?: (error: unknown) => void;
}

export function warmWorkstation({ gl, camera, world, surface, subject, portfolio, progress, complete, fail }: WarmupOptions) {
  const batches: Scene[] = [];
  const collect = (roots: readonly Object3D[], environment: Scene) => {
    const lights: Light[] = [];
    const meshes: Mesh[] = [];
    for (const root of roots) root.traverseVisible(object => {
      if (object instanceof Light) lights.push(object);
      if (object instanceof Mesh) meshes.push(object);
    });
    for (let i = 0; i < meshes.length; i += CONFIG.workstation.WARMUP_BATCH_SIZE) {
      const batch = new Scene();
      batch.environment = environment.environment;
      batch.environmentIntensity = environment.environmentIntensity;
      batch.fog = environment.fog;
      batch.matrixWorldAutoUpdate = false;
      batch.children.push(...lights);
      for (const mesh of meshes.slice(i, i + CONFIG.workstation.WARMUP_BATCH_SIZE)) {
        batch.children.push(mesh.children.length ? mesh.clone(false) : mesh);
      }
      batches.push(batch);
    }
  };
  if (surface) collect(subject ? subjectRoots(surface, subject) : surface.children, world);
  else if (subject) collect(subject.children, world);
  if (portfolio) {
    const { page, portrait, desktop } = portfolio;
    const pageLights: Light[] = [];
    for (const child of page.children) {
      child.traverseVisible(object => { if (object instanceof Light) pageLights.push(object); });
    }
    collect([portrait, ...pageLights], world);
    collect(desktop.children, desktop);
  }
  if (!batches.length) {
    complete?.();
    return () => {};
  }
  const target = new WebGLRenderTarget(4, 4);
  const release = () => {
    if (!batches.length) return;
    target.dispose();
    batches.length = 0;
  };
  let index = 0;
  let linked: (() => boolean) | undefined;
  let timer: number;
  const step = () => {
    const previous = gl.getRenderTarget();
    const face = gl.getActiveCubeFace();
    const mip = gl.getActiveMipmapLevel();
    try {
      gl.setRenderTarget(target);
      if (!linked) {
        linked = compilePrograms(gl, batches, camera);
      } else if (!linked()) {
        timer = window.setTimeout(step, CONFIG.workstation.SHADER_POLL_MS);
        return;
      } else {
        const batch = batches[index];
        const culled = batch.children.filter(object => object instanceof Mesh && object.frustumCulled);
        for (const object of culled) object.frustumCulled = false;
        try {
          gl.render(batch, camera);
        } finally {
          for (const object of culled) object.frustumCulled = true;
        }
        index++;
        progress?.(index / batches.length);
      }
    } catch (error) {
      release();
      if (!fail) throw error;
      fail(error);
      return;
    } finally {
      gl.setRenderTarget(previous, face, mip);
    }
    if (index < batches.length) timer = window.setTimeout(step, 0);
    else {
      release();
      complete?.();
    }
  };
  timer = window.setTimeout(step, 0);
  return () => { window.clearTimeout(timer); release(); };
}
