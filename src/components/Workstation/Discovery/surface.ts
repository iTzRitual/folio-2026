import {
  Box3, DoubleSide, Matrix4, Mesh, NoBlending, ShaderMaterial,
  Vector4, type Camera, type Group, type Material, type Object3D, type Scene,
} from "three";
import { sceneTargets, type SceneTarget } from "@/config/sceneHints";

export const maskColors = [
  new Vector4(1, 0, 0, 0),
  new Vector4(1, 1, 0, 0),
  new Vector4(0, 0, 1, 0),
  new Vector4(0, 0, 0, 1),
  new Vector4(0, 1, 0, 0),
  new Vector4(0, 0, 0, 0),
];

export function newMasks() {
  return maskColors.map((value, i) => new ShaderMaterial({
    uniforms: { dye: { value } },
    vertexShader: `
      void main(){
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform vec4 dye;
      void main(){ gl_FragColor = dye; }
    `,
    toneMapped: false,
    side: DoubleSide,
    depthTest: i !== 1,
    depthWrite: i !== 1,
    blending: NoBlending,
  }));
}

function drawsColor(material: Material) {
  return material.visible && material.colorWrite && (!material.transparent || material.opacity > 0);
}

function visibleSpeakerPart(source: Object3D, camera: Camera) {
  if (!(source instanceof Mesh) || !source.layers.test(camera.layers)) return false;
  for (let node: Object3D | null = source; node; node = node.parent) {
    if (!node.visible) return false;
  }
  const { material } = source;
  return Array.isArray(material) ? material.some(drawsColor) : drawsColor(material);
}

const box = new Box3();
const modelView = new Matrix4();
const projection = new Matrix4();

export function makeSurface(key: SceneTarget | null, matte: Scene, masks: ShaderMaterial[]) {
  const spec = key && sceneTargets[key];
  const proxies: { source: Object3D; mesh: Mesh }[] = [];
  const bounds = new Box3();
  const names = spec && "maskRoot" in spec ? [spec.maskRoot] : spec?.names ?? ["ContactSheet"];
  const channel = spec?.channel ?? maskColors.length - 1;
  const isSpeaker = key === "leftSpeaker" || key === "rightSpeaker";
  const isDisc = key === "record" || key === "cabinetPlayer";
  const selector = `button[data-scene-item="${key}"]`;
  let owner: Group | null = null;
  let previous: Object3D | undefined;
  let button: HTMLButtonElement | null = null;

  function reset() {
    for (const { mesh } of proxies) matte.remove(mesh);
    proxies.length = 0;
  }

  function build(room: Group) {
    reset();
    owner = room;
    previous = room.getObjectByName(names[0]);
    for (const name of names) {
      room.getObjectByName(name)?.traverse(node => {
        if (!(node instanceof Mesh) || key === "rack" && !node.name) return;
        const mesh = new Mesh(node.geometry, masks[channel]);
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = channel === 1 ? 2 : 0;
        mesh.frustumCulled = false;
        proxies.push({ source: isDisc && node.parent ? node.parent : node, mesh });
        matte.add(mesh);
      });
    }
  }

  return {
    key, spec, channel, enabled: false, heat: 0, approach: 0,
    x: 0, y: 0, w: 0, h: 0, u: 0, v: 0, hovered: false,
    get button() { return button; },
    ready() {
      if (!key) return false;
      if (!button?.isConnected) button = document.querySelector<HTMLButtonElement>(selector);
      return !!button && !button.hidden && !button.closest("[hidden],[inert]");
    },
    hide() {
      if (!this.enabled) return;
      this.enabled = false;
      this.hovered = false;
      this.approach = this.heat = 0;
      for (const { mesh } of proxies) mesh.visible = false;
    },
    project(room: Group, camera: Camera, width: number, height: number) {
      if (owner !== room || !previous?.parent || !proxies.length) {
        build(room);
      }
      bounds.makeEmpty();
      for (const { source, mesh } of proxies) {
        mesh.visible = key === "rack" ? source.visible : !isSpeaker || visibleSpeakerPart(source, camera);
        if (!mesh.visible) continue;
        source.updateWorldMatrix(true, false);
        if (!mesh.matrix.equals(source.matrixWorld)) {
          mesh.matrix.copy(source.matrixWorld);
          mesh.matrixWorldNeedsUpdate = true;
        }
        if (!spec) continue;
        modelView.multiplyMatrices(camera.matrixWorldInverse, source.matrixWorld);
        projection.multiplyMatrices(camera.projectionMatrix, modelView);
        box.copy(mesh.geometry.boundingBox!);
        if (key === "rack") box.max.x = box.min.x;
        bounds.union(box.applyMatrix4(projection));
      }
      this.enabled = isSpeaker ? !bounds.isEmpty() : proxies.length > 0;
      if (!spec || !this.enabled) return;
      this.x = (1 + bounds.min.x) * width * .5;
      this.y = (1 - bounds.max.y) * height * .5;
      this.w = (bounds.max.x - bounds.min.x) * width * .5;
      this.h = (bounds.max.y - bounds.min.y) * height * .5;
      this.u = this.x + spec.point[0] * this.w;
      this.v = this.y + spec.point[1] * this.h;
      if (key === "sleeve" && this.u < 22) {
        this.u = this.x + this.w - 35;
      }
    },
  };
}

export type Surface = ReturnType<typeof makeSurface>;
