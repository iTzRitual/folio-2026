import {
  AdditiveBlending, Camera, Color, DoubleSide, Group, InstancedMesh, LinearMipmapLinearFilter,
  Matrix4, Mesh, MultiplyBlending, PlaneGeometry, Scene, ShaderMaterial, Uniform, Vector2,
  Vector3, Vector4, WebGLRenderTarget, type Object3D, type WebGLRenderer,
} from "three";
import { CONFIG } from "@/config/constants";
import { mistVisibility } from "./studioMist";

const settings = CONFIG.workstation.LIGHT_SHADOW;

export type ShadowSurface = {
  name: keyof typeof settings.pixels;
  position: Vector3;
  size: Vector2;
  casters: (Object3D | undefined)[];
  edges?: Vector4;
  opening?: Vector4;
};

export type ShadowLights = {
  lamp?: Vector3;
  window: Vector3;
  power: Uniform<number>;
  sky: Uniform<number>;
  sunlight: { viewToWindow: Uniform<Matrix4>; desktopY: Uniform<number>; mistFrame: Uniform<Vector4> };
};

const projectVertex = `
  uniform mat4 toPlane;
  uniform vec2 extent;
  uniform vec3 projection;
  varying float height;
  void main() {
    vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    vec3 local = (toPlane * modelMatrix * p).xyz;
    height = local.z;
    float w = 1. - local.z * projection.z;
    vec2 xy = (local.xy - projection.xy * local.z) * 2. / extent;
    gl_Position = vec4(xy, (local.z + .004) * .5 - w, w);
  }
`;

const projectFragment = `
  uniform float softness;
  uniform vec4 contactRange;
  uniform vec4 contactWeight;
  varying float height;
  void main() {
    float h = max(0., height);
    if (softness == 0.) {
      gl_FragColor = contactWeight * exp(-h / contactRange);
    } else {
      float radius = max(1., softness * h * gl_FragCoord.w);
      float band = clamp(log2(radius) * .5, 0., 3.);
      gl_FragColor = max(vec4(0.), 1. - abs(vec4(0., 1., 2., 3.) - band));
    }
  }
`;

const planeVertex = `
  varying vec2 vUv;
  varying vec3 vEye;
  void main() {
    vUv = uv;
    vec4 point = modelViewMatrix * vec4(position, 1.);
    vEye = point.xyz;
    gl_Position = projectionMatrix * point;
  }
`;

const filterFragment = `
  uniform sampler2D mask;
  uniform vec2 texel;
  uniform vec3 channel;
  uniform vec2 extent;
  uniform vec4 edges;
  uniform vec4 opening;
  uniform vec3 lamp;
  uniform float ambient;
  uniform float seamWidth;
  uniform float lampWeight;
  varying vec2 vUv;
  vec4 blur(float lod) {
    vec2 r = texel * exp2(lod) * .82;
    vec2 s = vec2(r.x, -r.y);
    return .2 * (textureLod(mask, vUv, lod)
      + textureLod(mask, vUv - r, lod) + textureLod(mask, vUv + r, lod)
      + textureLod(mask, vUv - s, lod) + textureLod(mask, vUv + s, lod));
  }
  void main() {
    vec2 p = (vUv - .5) * extent;
    if (all(lessThan(abs(p - opening.xy), opening.zw))) discard;
    float amount = blur(0.).r + blur(2.).g + blur(4.).b + blur(6.).a;
    float falloff = 0.;
    if (channel.r > 0.) {
      vec4 distanceToEdge = vec4(vUv, 1. - vUv) * extent.xyxy;
      float seam = dot(edges, exp(-distanceToEdge / seamWidth));
      amount = min(.94, min(1., amount) * ambient + seam * max(0., 1. - amount));
      falloff = lampWeight * (1. - smoothstep(.16, .95, length(vec3(p, 0.) - lamp)));
    }
    gl_FragColor = vec4(channel * min(1., amount), falloff);
  }
`;

const shadeFragment = `
  ${mistVisibility}
  varying vec3 vEye;
  uniform sampler2D mask;
  uniform float power;
  uniform float sky;
  varying vec2 vUv;
  void main() {
    vec4 shade = texture2D(mask, vUv);
    float warm = power * shade.a;
    vec3 blocked = sky * shade.g * vec3(1.04, 1., .96) * (1. - .76 * warm)
      + warm * shade.b * vec3(1., .86, .59);
    vec3 shadow = (1. - shade.r) * (1. - min(blocked, vec3(.89)));
    if (mistFrame.z > 0.) {
      vec3 p = (viewToWindow * vec4(vEye, 1.)).xyz;
      shadow = mix(vec3(1.), shadow, studioVisibility(p, length(p - viewToWindow[3].xyz)));
    }
    gl_FragColor = vec4(shadow, 1.);
  }
`;

function collectCasters(sources: ShadowSurface["casters"], material: ShaderMaterial) {
  const scene = new Scene();
  scene.matrixWorldAutoUpdate = false;
  for (const source of sources) source?.traverseVisible(object => {
    if (!(object instanceof Mesh) || object.name === "WindowLandscape" || object.name === "ShinjukuSkyline") return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.every(m => m.transparent || m.transmission > 0 || !m.visible)) return;
    const mesh = object instanceof InstancedMesh ? object.clone(false) : new Mesh(object.geometry, material);
    mesh.material = material;
    mesh.frustumCulled = false;
    mesh.matrixWorld.copy(object.matrixWorld);
    scene.add(mesh);
  });
  return scene;
}

export function bakeWorkstationShadows(gl: WebGLRenderer, room: Object3D, surfaces: ShadowSurface[], lights: ShadowLights) {
  const { viewToWindow, desktopY, mistFrame } = lights.sunlight;
  const group = new Group();
  const camera = new Camera();
  const toPlane = new Matrix4();
  const extent = new Vector2();
  const projection = new Vector3();
  const softness = new Uniform(0);
  const channel = new Vector3();
  const texel = new Vector2();
  const lamp = new Vector3();
  const lampWeight = new Uniform(0);
  const capture = new ShaderMaterial({
    uniforms: {
      toPlane: new Uniform(toPlane), extent: new Uniform(extent), projection: new Uniform(projection), softness,
      contactRange: new Uniform(new Vector4(...settings.contactRange)),
      contactWeight: new Uniform(new Vector4(...settings.contactWeight)),
    },
    vertexShader: projectVertex, fragmentShader: projectFragment, side: DoubleSide, toneMapped: false,
  });
  const scratch = new WebGLRenderTarget(1, 1, {
    generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  });
  const filter = new ShaderMaterial({
    uniforms: {
      mask: new Uniform(scratch.texture), texel: new Uniform(texel), channel: new Uniform(channel),
      extent: new Uniform(extent), edges: new Uniform(new Vector4()), opening: new Uniform(new Vector4()),
      ambient: new Uniform(settings.ambient), seamWidth: new Uniform(settings.seamWidth),
      lamp: new Uniform(lamp), lampWeight,
    },
    vertexShader: planeVertex, fragmentShader: filterFragment,
    transparent: true, blending: AdditiveBlending, premultipliedAlpha: true,
    depthWrite: false, depthTest: false, toneMapped: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), filter);
  const previous = gl.getRenderTarget();
  const face = gl.getActiveCubeFace();
  const mip = gl.getActiveMipmapLevel();
  const clearColor = gl.getClearColor(new Color());
  const clearAlpha = gl.getClearAlpha();
  const autoClear = gl.autoClear;
  const targets: WebGLRenderTarget[] = [];
  const dispose = () => {
    for (const target of targets) target.dispose();
    for (const mesh of group.children) {
      if (!(mesh instanceof Mesh)) continue;
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    group.clear();
  };
  try {
    gl.autoClear = false;
    gl.setClearColor(0, 0);
    for (const surface of surfaces) {
      extent.copy(surface.size);
      const width = settings.pixels[surface.name];
      const height = Math.round(width * extent.y / extent.x);
      const target = new WebGLRenderTarget(width, height, { depthBuffer: false });
      targets.push(target);
      gl.setRenderTarget(target);
      gl.clear();
      scratch.setSize(width, height);
      texel.set(1 / width, 1 / height);
      const rear = surface.name === "wall";
      const penumbra = rear ? settings.wallPenumbra : 1;
      lampWeight.value = !lights.lamp ? 0 : rear ? settings.wallLamp : surface.name === "desk" ? 1 : 0;
      filter.uniforms.edges.value = surface.edges ?? new Vector4(0, 0, 0, 0);
      filter.uniforms.opening.value = surface.opening ?? new Vector4(0, 0, 0, 0);
      const mesh = new Mesh(new PlaneGeometry(extent.x, extent.y), new ShaderMaterial({
        uniforms: { mask: new Uniform(target.texture), power: lights.power, sky: lights.sky, viewToWindow, desktopY, mistFrame },
        transparent: true, depthWrite: false, toneMapped: false,
        blending: MultiplyBlending, premultipliedAlpha: true,
        vertexShader: planeVertex, fragmentShader: shadeFragment,
      }));
      mesh.name = `Shadow_${surface.name}`;
      mesh.position.copy(surface.position);
      if (surface.name === "side") mesh.rotation.y = -Math.PI / 2;
      else if (surface.name !== "wall") mesh.rotation.x = -Math.PI / 2;
      mesh.translateZ(CONFIG.workstation.CONTACT_SHADOW_OFFSET);
      mesh.raycast = () => null;
      mesh.renderOrder = -1;
      mesh.updateMatrix();
      group.add(mesh);
      toPlane.copy(mesh.matrix).invert();
      if (lights.lamp) lamp.copy(lights.lamp).applyMatrix4(toPlane);
      const window = lights.window.clone().applyMatrix4(toPlane);
      toPlane.multiply(room.matrixWorld.clone().invert());
      const scene = collectCasters(surface.casters, capture);
      const project = (source: Vector3 | null, radius: number) => {
        if (source && source.z <= 0) return;
        projection.set(0, 0, 0);
        if (source) projection.set(source.x, source.y, 1).divideScalar(source.z);
        softness.value = radius * penumbra * projection.z * width / extent.x;
        gl.setRenderTarget(scratch);
        gl.clear();
        gl.render(scene, camera);
        gl.setRenderTarget(target);
        gl.render(quad, camera);
      };
      try {
        channel.set(1, 0, 0);
        project(null, 0);
        channel.set(0, 1, 0);
        project(window, settings.windowRadius);
        if (lampWeight.value > 0) {
          channel.set(0, 0, 1);
          project(lamp, settings.lampRadius);
        }
      } finally {
        for (const caster of scene.children) if (caster instanceof InstancedMesh) caster.dispose();
        scene.clear();
      }
    }
  } catch (error) {
    dispose();
    throw error;
  } finally {
    gl.setRenderTarget(previous, face, mip);
    gl.setClearColor(clearColor, clearAlpha);
    gl.autoClear = autoClear;
    scratch.dispose();
    capture.dispose();
    filter.dispose();
    quad.geometry.dispose();
  }
  return { group, dispose };
}
