import {
  Camera, Color, DepthTexture, DoubleSide, Group, LessEqualCompare, LinearFilter, Matrix4, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, RedFormat, Scene, Uniform, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget,
  type Object3D, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { studioSky, type DebugSettings } from "@/config/debugSettings";
import { mistRadiance, mistVisibility, roomMist } from "@/lib/studioMist";

const sun = CONFIG.workstation.SUNSET;
const blind = CONFIG.workstation.BLIND;
const falloff = CONFIG.workstation.STUDIO_VOID;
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
    if (!(object instanceof Mesh) || object.morphTargetInfluences || object.name === "ContactSheet" || object.parent?.name === "ContactPhone") return;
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
  ${mistVisibility}
  uniform vec3 duskDirection;
  uniform vec3 duskRadiance;
  uniform highp sampler2DShadow duskDepth;
  uniform float duskTexel;
  uniform vec3 studioVoid;
  uniform float wallExtension;
  uniform float night;
  const vec2 openingHalf = vec2(${w}, ${h});
  const float beamRange = ${sun.range};
  vec3 beamSpace(vec3 p) {
    return vec3(p.xy - vec2(${dx}, ${dy}) * p.z - vec2(0., ${sun.centerY}), p.z);
  }
  float clothTransmission(vec3 p) {
    float y = p.y + ${sun.centerY + dy * blind.inset};
    return mix(1., ${blind.transmission}, smoothstep(${blind.top - blind.drop - .02}, ${blind.top - blind.drop + .02}, y));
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
    return visible * .25 * smoothstep(0., penumbra, edge) * clothTransmission(p);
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
      scattered += visible * clothTransmission(p) * smoothstep(0., .09, min(edge.x, edge.y)) * exp(-2.3 * p.z);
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
  float eyeDistance = length(beamPoint - viewer);
  float haze = dust(beamSpace(viewer), beam, eyeDistance) * ${sun.density};
  outgoingLight += duskRadiance * haze;
  #ifndef STUDIO_PLAYFIELD
    float above = smoothstep(${falloff.end}, ${falloff.start}, beamPoint.y - desktopY);
    float lateral = max(-beamPoint.x, beamPoint.x - wallExtension);
    float nearWall = 1. - smoothstep(${falloff.sideStart}, ${falloff.sideEnd}, lateral);
    outgoingLight = mix(outgoingLight, studioVoid, night * (1. - mistFrame.z) * (1. - above * nearWall));
  #endif
`;

export function sunshaftUniforms() {
  return {
    viewToWindow: new Uniform(new Matrix4()),
    duskRadiance: new Uniform(new Color()),
    duskDirection: new Uniform(new Vector3()),
    duskDepth: new Uniform<DepthTexture | null>(null),
    duskTexel: new Uniform(1),
    desktopY: new Uniform(0),
    wallExtension: new Uniform(0),
    night: new Uniform(1),
    studioVoid: new Uniform(new Color(falloff.color)),
    mistFrame: new Uniform(new Vector4(0, 0, 0, 0)),
  };
}

export function createSunshaft(gl: WebGLRenderer, room: Group, portrait: boolean, uniforms: ReturnType<typeof sunshaftUniforms>) {
  const window = room.getObjectByName("Window");
  if (!window) return;
  const side = room.getObjectByName("RightSideWall");
  const { RIGHT_WALL_X, WALL_SIZE } = CONFIG.workstation;
  const closed = RIGHT_WALL_X + WALL_SIZE.z / 2;
  room.updateWorldMatrix(true, true);
  const resolution = portrait ? sun.mobileResolution : sun.resolution;
  const shadow = windowDepth(gl, room, window, resolution);
  const { viewToWindow, duskRadiance, duskDirection, duskDepth, duskTexel, desktopY, night } = uniforms;
  duskDepth.value = shadow.depthTexture;
  duskTexel.value = 1 / resolution;
  return {
    apply(shader: WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = declarations + mistRadiance + shader.fragmentShader
        .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${direct}`)
        .replace("#include <opaque_fragment>", `${mist}\n#include <opaque_fragment>`)
        .replace("#include <colorspace_fragment>", `${roomMist}\n#include <colorspace_fragment>`);
    },
    update(camera: Camera, lighting: DebugSettings["lighting"], sillHeight: number, chase = false) {
      window.updateWorldMatrix(true, false);
      viewToWindow.value.copy(window.matrixWorld).invert().multiply(camera.matrixWorld);
      duskDirection.value.set(-dx, -dy, -1).transformDirection(window.matrixWorld).transformDirection(camera.matrixWorldInverse);
      night.value = Number(lighting.mode === "night");
      const depth = Math.max(0, (side?.position.x ?? closed) - closed);
      const shade = Math.max(0, RIGHT_WALL_X - window.position.x - falloff.sideStart);
      const opening = Math.min(1, depth / WALL_SIZE.z);
      uniforms.wallExtension.value = depth + shade * opening;
      uniforms.mistFrame.value.set(window.position.x, window.position.z, opening, chase ? falloff.mist.opacity : 0);
      desktopY.value = -sillHeight;
      const palette = sun[studioSky(lighting)];
      duskRadiance.value.set(palette.color).multiplyScalar(palette.strength * lighting.windowLight / CONFIG.workstation.WINDOW_LIGHT);
    },
    dispose() {
      if (duskDepth.value === shadow.depthTexture) duskDepth.value = null;
      shadow.dispose();
    },
  };
}
