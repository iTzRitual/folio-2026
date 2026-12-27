import {
  BackSide, BufferAttribute, BufferGeometry, Color, HalfFloatType, LinearMipmapLinearFilter, Mesh,
  OrthographicCamera, ShaderMaterial, Vector3, WebGLRenderTarget,
  type Euler, type WebGLRenderer,
} from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PRISM } from "@/config/studyPrism";

const vertexShader = `
varying vec3 vNormalView;
varying float vDepth;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vNormalView = normalMatrix * normal;
  vDepth = (p.z + 4.) * 0.25 + 0.5;
  gl_Position = projectionMatrix * p;
}
`;

const fragmentShader = `
varying vec3 vNormalView;
varying float vDepth;
void main() {
  gl_FragColor = vec4(normalize(vNormalView), vDepth);
}
`;

export function createOptics(source: Mesh, rotation: Euler) {
  const position = source.geometry.getAttribute("position");
  const vertices = new BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    vertices.setXYZ(i, position.getX(i), position.getY(i), position.getZ(i));
  }
  const raw = new BufferGeometry().setAttribute("position", vertices).setIndex(source.geometry.index);
  const shape = mergeVertices(raw).center().applyQuaternion(source.quaternion.clone().setFromEuler(rotation));
  shape.computeVertexNormals();
  shape.computeBoundingBox();
  const bounds = shape.boundingBox!;
  const center = bounds.getCenter(new Vector3());
  const extent = (bounds.max.y - bounds.min.y) * PRISM.fieldWidth / 2;
  shape.translate(-center.x, -center.y, -center.z);

  const outside = new ShaderMaterial({ vertexShader, fragmentShader });
  const inside = new ShaderMaterial({ vertexShader, fragmentShader, side: BackSide });
  const skull = new Mesh(shape, outside);
  const lens = new OrthographicCamera(-extent, extent, extent, -extent, 0.01, 8);
  lens.position.z = 4;
  const front = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const back = front.clone();
  const title = new WebGLRenderTarget(PRISM.titleResolution, 512, {
    depthBuffer: false,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const camera = new OrthographicCamera();
  const clear = new Color();
  let recorded = false;

  function capture(gl: WebGLRenderer, word: Mesh, pitch: number, yaw: number, roll: number, resolution: number) {
    const settled = Math.abs(skull.rotation.x - pitch) < PRISM.angleEpsilon &&
      Math.abs(skull.rotation.y - yaw) < PRISM.angleEpsilon &&
      Math.abs(skull.rotation.z - roll) < PRISM.angleEpsilon;
    if (recorded && front.width === resolution && settled) return;
    front.setSize(resolution, resolution);
    back.setSize(resolution, resolution);
    const target = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.getClearColor(clear);
    gl.setClearColor(0, 0);
    try {
      if (!recorded && word.geometry.boundingBox) {
        word.updateWorldMatrix(true, false);
        const box = word.geometry.boundingBox;
        const scale = word.parent?.scale.x ?? 1;
        const w = (box.max.x - box.min.x) * scale;
        const h = (box.max.y - box.min.y) * scale;
        camera.left = -w * PRISM.titlePadding / 2;
        camera.right = -camera.left;
        camera.top = h * PRISM.titlePadding / 2;
        camera.bottom = -camera.top;
        camera.position.setFromMatrixPosition(word.matrixWorld);
        camera.position.y -= h / 2;
        camera.position.z += 1;
        camera.updateProjectionMatrix();
        gl.setRenderTarget(title);
        gl.clear();
        gl.render(word, camera);
        recorded = true;
      }
      skull.rotation.set(pitch, yaw, roll);
      skull.material = outside;
      gl.setRenderTarget(front);
      gl.clear();
      gl.render(skull, lens);
      skull.material = inside;
      gl.setRenderTarget(back);
      gl.clear();
      gl.render(skull, lens);
    } finally {
      gl.setRenderTarget(target);
      gl.setClearColor(clear, alpha);
    }
  }

  return {
    front, back, title, capture,
    invalidate() { recorded = false; },
    dispose() {
      shape.dispose();
      outside.dispose();
      inside.dispose();
      front.dispose();
      back.dispose();
      title.dispose();
    },
  };
}
