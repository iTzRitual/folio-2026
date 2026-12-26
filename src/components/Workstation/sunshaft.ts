import {
  Camera, Color, DepthTexture, DoubleSide, Group, LessEqualCompare, LinearFilter, Matrix4, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, RedFormat, Scene, Uniform, UnsignedIntType, Vector3, WebGLRenderTarget,
  type Object3D, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import type { DebugSettings } from "@/config/debugSettings";

const sun = CONFIG.workstation.SUNSET;
const [dx, dy] = sun.travel;
const [w, h] = sun.halfSize;

export function sunlightProjection() {
  return new Matrix4().set(
    1 / w, 0, -dx / w, 0,
    0, 1 / h, -dy / h, -sun.centerY / h,
    0, 0, 2 / sun.range, -1,
    0, 0, 0, 1,
  );
}

function windowDepth(gl: WebGLRenderer, room: Group, window: Object3D, resolution: number) {
  const depth = new DepthTexture(resolution, resolution, UnsignedIntType);
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = depth.magFilter = LinearFilter;
  const target = new WebGLRenderTarget(resolution, resolution, { depthTexture: depth, format: RedFormat });
  const scene = new Scene();
  const camera = new Camera();
  const material = new MeshDepthMaterial({ side: DoubleSide, colorWrite: false });
  scene.matrixWorldAutoUpdate = false;
  scene.overrideMaterial = material;
  camera.matrixWorldAutoUpdate = false;
  camera.matrixWorld.copy(window.matrixWorld);
  camera.matrixWorldInverse.copy(window.matrixWorld).invert();
  camera.projectionMatrix.copy(sunlightProjection());
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  room.traverseVisible(object => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (!materials.some(m => m instanceof MeshStandardMaterial && !m.transparent && m.visible)) return;
    if (object.children.length === 0) scene.children.push(object);
    else {
      const copy = new Mesh(object.geometry, material);
      copy.matrixWorld.copy(object.matrixWorld);
      scene.add(copy);
    }
  });
  const previous = gl.getRenderTarget();
  const face = gl.getActiveCubeFace();
  const mip = gl.getActiveMipmapLevel();
  try {
    gl.setRenderTarget(target);
    gl.clearDepth();
    gl.render(scene, camera);
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    gl.setRenderTarget(previous, face, mip);
    material.dispose();
  }
  return target;
}

const declarations = `
  uniform mat4 viewToWindow;
  uniform vec3 duskDirection;
  uniform vec3 duskRadiance;
  uniform highp sampler2DShadow duskDepth;
  uniform float duskTexel;
  const vec2 openingHalf = vec2(${w}, ${h});
  const float beamRange = ${sun.range};
  vec3 beamSpace(vec3 p) {
    return vec3(p.xy - vec2(${dx}, ${dy}) * p.z - vec2(0., ${sun.centerY}), p.z);
  }
  float sunlight(vec3 p, float cosine) {
    vec2 gap = openingHalf - abs(p.xy);
    float edge = min(gap.x, gap.y);
    if (p.z <= 0. || p.z >= beamRange || edge <= 0. || cosine <= 0.) return 0.;
    float penumbra = ${sun.feather} * (.25 + p.z);
    vec2 uv = p.xy * .5 / openingHalf + .5;
    float z = (p.z - ${sun.bias} * (2. - cosine)) / beamRange;
    vec2 r = vec2(.55, 1.4) * duskTexel;
    vec2 s = vec2(-r.y, r.x);
    float visible = texture(duskDepth, vec3(uv + r, z)) + texture(duskDepth, vec3(uv - r, z))
      + texture(duskDepth, vec3(uv + s, z)) + texture(duskDepth, vec3(uv - s, z));
    return visible * .25 * smoothstep(0., penumbra, edge);
  }
  float dust(vec3 start, vec3 endPoint, float distanceToEye) {
    vec3 ray = endPoint - start;
    vec3 inv = 1. / (ray + vec3(.000001));
    vec3 a = (vec3(-openingHalf, 0.) - start) * inv;
    vec3 b = (vec3(openingHalf, beamRange) - start) * inv;
    vec3 lo = min(a, b), hi = max(a, b);
    float entry = max(0., max(lo.x, max(lo.y, lo.z)));
    float leave = min(1., min(hi.x, min(hi.y, hi.z)));
    if (leave <= entry) return 0.;
    float scattered = 0.;
    for (int i = 0; i < 3; i++) {
      vec3 p = start + ray * mix(entry, leave, (float(i) + .5) / 3.);
      vec2 uv = p.xy * .5 / openingHalf + .5;
      float visible = texture(duskDepth, vec3(uv, p.z / beamRange));
      vec2 edge = openingHalf - abs(p.xy);
      scattered += visible * smoothstep(0., .09, min(edge.x, edge.y)) * exp(-2.3 * p.z);
    }
    return scattered * (leave - entry) * distanceToEye / 3.;
  }
`;

const direct = `
  vec3 beamPoint = (viewToWindow * vec4(-vViewPosition, 1.)).xyz;
  vec3 beam = beamSpace(beamPoint);
  float lit = sunlight(beam, dot(geometryNormal, duskDirection));
  if (lit > 0.) {
    IncidentLight dusk;
    dusk.visible = true;
    dusk.direction = duskDirection;
    dusk.color = duskRadiance * lit;
    RE_Direct(dusk, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
`;

const mist = `
  vec3 viewer = viewToWindow[3].xyz;
  float haze = dust(beamSpace(viewer), beam, length(beamPoint - viewer)) * ${sun.density};
  outgoingLight += duskRadiance * haze;
`;

export function createSunshaft(gl: WebGLRenderer, room: Group, portrait: boolean) {
  const window = room.getObjectByName("Window");
  if (!window) return;
  room.updateWorldMatrix(true, true);
  const resolution = portrait ? sun.mobileResolution : sun.resolution;
  const shadow = windowDepth(gl, room, window, resolution);
  const viewToWindow = new Uniform(new Matrix4());
  const duskRadiance = new Uniform(new Color());
  const duskDirection = new Uniform(new Vector3());
  const duskDepth = new Uniform(shadow.depthTexture);
  const duskTexel = new Uniform(1 / resolution);
  return {
    apply(shader: WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms, { viewToWindow, duskRadiance, duskDirection, duskDepth, duskTexel });
      shader.fragmentShader = declarations + shader.fragmentShader
        .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${direct}`)
        .replace("#include <opaque_fragment>", `${mist}\n#include <opaque_fragment>`);
    },
    update(camera: Camera, lighting: DebugSettings["lighting"]) {
      window.updateWorldMatrix(true, false);
      viewToWindow.value.copy(window.matrixWorld).invert().multiply(camera.matrixWorld);
      duskDirection.value.set(-dx, -dy, -1).transformDirection(window.matrixWorld).transformDirection(camera.matrixWorldInverse);
      const palette = sun[lighting.mode];
      duskRadiance.value.set(palette.color).multiplyScalar(palette.strength * lighting.windowLight / CONFIG.workstation.WINDOW_LIGHT);
    },
    dispose() { shadow.dispose(); },
  };
}
