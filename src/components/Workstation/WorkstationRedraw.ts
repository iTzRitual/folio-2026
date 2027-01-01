import {
  DoubleSide, Light, Matrix4, Mesh, Vector4,
  type Camera, type Group, type Material, type Object3D, type Texture,
} from "three";
import type { EffectComposer } from "postprocessing";
import { CONFIG } from "@/config/constants";
import { MONITOR_DEFAULTS, type MonitorState } from "@/lib/monitorState";
import { redrawRegion } from "./redrawRegion";

const controls = Object.keys(MONITOR_DEFAULTS) as (keyof MonitorState)[];
const { SETTLE_SECONDS } = CONFIG.workstation.IDLE_REDRAW;
type Signal = number | string | boolean | undefined;

export class WorkstationRedraw {
  private surface: Group | null = null;
  private readonly view = new Matrix4();
  private readonly projection = new Matrix4();
  private readonly original = new Vector4();
  private readonly previous: Signal[] = [];
  private index = 0;
  private changed = false;
  private dockStrip = 1;
  private settled = 0;
  private fullFrames = 0;
  private limitedAt = -Infinity;
  private region: ReturnType<typeof redrawRegion> | undefined;

  prepare(surface: Group, dock: Texture, toolbar: Texture, monitor: MonitorState, dockHeightRatio = 1, desktopVersion = 0) {
    this.surface = surface;
    this.index = 0;
    this.changed = false;
    this.track(surface.id);
    this.track(dock.id);
    this.track(toolbar.id);
    this.track(toolbar.version);
    this.track(desktopVersion);
    for (const key of controls) this.track(monitor[key]);
    this.dockStrip = this.changed ? 1 : dockHeightRatio;
    this.track(dock.version);
  }

  get desktopUpdateRatio() {
    if (!this.surface?.visible) return null;
    return this.changed ? this.dockStrip : 1;
  }

  private track(value: Signal) {
    if (this.previous[this.index] !== value) {
      this.changed = true;
      this.previous[this.index] = value;
    }
    this.index++;
  }

  private trackMaterial(material: Material & { map?: Texture | null }) {
    this.track(material.uuid);
    this.track(material.visible);
    this.track(material.opacity);
    this.track(material.side);
    if (!material.transparent || material.side !== DoubleSide || material.forceSinglePass) this.track(material.version);
    this.track(material.map?.id);
    this.track(material.map?.version);
  }

  private inspect = (object: Object3D) => {
    if (!(object instanceof Mesh || object instanceof Light)) return;
    this.track(object.id);
    this.track(object.layers.mask);
    const rigid = object.name === "VinylRecord" && object.parent ? object.parent : object;
    const matrix = rigid.matrixWorld.elements;
    for (let i = 0; i < 16; i++) this.track(matrix[i]);
    if (object instanceof Light) {
      this.track(object.intensity);
      this.track(object.color.r);
      this.track(object.color.g);
      this.track(object.color.b);
    } else {
      this.track(object.geometry.id);
      if (Array.isArray(object.material)) {
        for (const material of object.material) this.trackMaterial(material);
      } else {
        this.trackMaterial(object.material);
      }
    }
  };

  invalidate() {
    this.settled = 0;
    this.fullFrames = 0;
    this.region = undefined;
    this.surface = null;
  }

  canRaiseQuality(now: number) {
    return now - this.limitedAt >= CONFIG.performanceMonitor.DECLINE_COOLDOWN_MS;
  }

  canReuseScreen(camera: Camera) {
    return !!this.surface?.visible && !this.changed && !!this.region &&
      this.view.equals(camera.matrixWorld) && this.projection.equals(camera.projectionMatrix);
  }

  render(composer: Pick<EffectComposer, "inputBuffer" | "render">, camera: Camera, delta: number) {
    const target = composer.inputBuffer;
    const surface = this.surface;
    this.surface = null;
    if (!surface?.visible || target.scissorTest || !target.samples || delta > SETTLE_SECONDS ||
        !this.view.equals(camera.matrixWorld) || !this.projection.equals(camera.projectionMatrix)) {
      this.invalidate();
      this.view.copy(camera.matrixWorld);
      this.projection.copy(camera.projectionMatrix);
      return composer.render(delta);
    }
    this.track(target.texture.id);
    this.track(target.width);
    this.track(target.height);
    this.track(target.samples);
    this.track(camera.layers.mask);
    if (this.changed) {
      this.invalidate();
      return composer.render(delta);
    }
    surface.updateWorldMatrix(true, true);
    surface.traverseVisible(this.inspect);
    if (this.changed || this.previous.length !== this.index) {
      this.previous.length = this.index;
      this.invalidate();
    } else if (this.settled < SETTLE_SECONDS) {
      this.settled += delta;
      this.fullFrames++;
    }
    if (this.settled < SETTLE_SECONDS) return composer.render(delta);

    if (this.region === undefined) {
      composer.render(delta);
      this.region = redrawRegion(surface, camera, target.width, target.height);
      return;
    }
    if (!this.region) return composer.render(delta);
    if (this.fullFrames < this.settled * CONFIG.performanceMonitor.UPPER_FPS) this.limitedAt = performance.now();
    const { scissor, excluded } = this.region;
    this.original.copy(target.scissor);
    target.scissor.copy(scissor);
    target.scissorTest = true;
    try {
      for (const mesh of excluded) mesh.visible = false;
      composer.render(delta);
    } catch (error) {
      this.invalidate();
      throw error;
    } finally {
      for (const mesh of excluded) mesh.visible = true;
      target.scissor.copy(this.original);
      target.scissorTest = false;
    }
  }
}
