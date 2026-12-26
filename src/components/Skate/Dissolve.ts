import {
  BufferAttribute, BufferGeometry, Color, Group, Material, Matrix4, Mesh, Points, ShaderMaterial, Uniform, Vector3, Vector4,
} from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { SKATE } from "@/config/skate";
import { BOARD_LENGTH } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";

const { fall, ride } = SKATE;
const sweep = `
  uniform float fallTime;
  uniform float fallEnd;
  float crumble(vec3 p) {
    vec3 cell = floor(p * 950.);
    vec3 h = fract(cell * vec3(.1031, .11369, .13787));
    h += dot(h, h.yzx + 19.19);
    float grain = fract((h.x + h.y) * h.z);
    float front = .5 + p.x / ${BOARD_LENGTH} * .77 + (grain - .5) * .17 + sin(p.z * 315. + p.x * 170.) * .045;
    return fallTime - mix(${fall.start}, fallEnd, clamp(front, 0., 1.));
  }`;

const vertexShader = `
  ${sweep}
  attribute vec4 grain;
  attribute vec3 tint;
  uniform vec3 velocity;
  uniform vec4 angles;
  uniform float resolution;
  varying vec4 flake;
  mat2 turn(float a) {
    return mat2(cos(a), sin(a), -sin(a), cos(a));
  }
  void main() {
    float age = crumble(position);
    float life = age / (${fall.life} * (.58 + .42 * grain.w));
    if (life < 0. || life >= 1.) {
      gl_Position = vec4(2.,2.,2.,1.);
      gl_PointSize = 1.;
      return;
    }
    vec3 p = position;
    p.yz = turn(angles.x - age * ${fall.roll}) * p.yz;
    p.xy = turn(angles.z + age * angles.w) * p.xy;
    p.zx = turn(angles.y) * p.zx;
    vec3 startSpeed = velocity + vec3(0., ${ride.gravity} * age, 0.);
    p -= (velocity + startSpeed) * .5 * age;
    float slip = (1. - exp(-age * 9.)) / 9.;
    p += startSpeed * slip * vec3(.84,.52,.84);
    vec3 wind = grain.xyz - .5;
    wind.xz = turn(life * 2.5) * wind.xz;
    p += (wind + vec3(.17, .35, -.08)) * age * ${fall.drift};
    vec4 view = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * view;
    float scale = resolution * length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] / max(.001, -view.z);
    float fade = 1. - smoothstep(.18, 1., life);
    gl_PointSize = clamp((.00036 + grain.w * .00092) * scale * sqrt(fade), 1., 14.);
    flake = vec4(mix(tint, vec3(.86,.85,.67), .55 * (1.-life)), fade * (.56 + .4 * grain.y));
  }`;

const fragmentShader = `
  varying vec4 flake;
  void main() {
    vec2 d = abs(gl_PointCoord - .5);
    if (d.x + d.y > .72) discard;
    gl_FragColor = flake;
    #include <colorspace_fragment>
  }`;

function sampleDeck(deck: Group, geometry: BufferGeometry) {
  const sources: { sampler: MeshSurfaceSampler; matrix: Matrix4; end: number; tint: Color }[] = [];
  const inverse = deck.matrixWorld.clone().invert();
  let area = 0;
  deck.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const sampler = new MeshSurfaceSampler(part).build();
    const matrix = new Matrix4().multiplyMatrices(inverse, part.matrixWorld);
    area += sampler.distribution!.at(-1)! * Math.abs(matrix.determinant()) ** (2 / 3);
    const name = (Array.isArray(part.material) ? part.material[0] : part.material).name;
    const tint = new Color(name.startsWith("Wheels |") ? "#dbfd61" : name.startsWith("Seven-ply") ? "#d7b897"
      : name === "Charcoal griptape" ? "#646875" : "#b2b7c8");
    sources.push({ sampler, matrix, end: area, tint });
  });
  const point = new Vector3();
  const positions = new Float32Array(fall.flakes * 3);
  const tints = new Float32Array(fall.flakes * 3);
  const grains = new Float32Array(fall.flakes * 4);
  let index = 0;
  for (let i = 0; i < fall.flakes; i++) {
    while (sources[index].end < area * (i + .5) / fall.flakes) index++;
    const source = sources[index];
    source.sampler.sample(point);
    point.applyMatrix4(source.matrix).toArray(positions, i * 3);
    source.tint.toArray(tints, i * 3);
  }
  for (let i = 0; i < grains.length; i++) grains[i] = Math.random();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("tint", new BufferAttribute(tints, 3));
  geometry.setAttribute("grain", new BufferAttribute(grains, 4));
}

export function deckDissolve() {
  const fallTime = new Uniform(0);
  const fallEnd = new Uniform<number>(fall.end);
  const worldToDeck = new Uniform(new Matrix4());
  const velocity = new Uniform(new Vector3());
  const angles = new Uniform(new Vector4());
  const resolution = new Uniform(1);
  const viewport = new Vector4();
  const points = new Points(new BufferGeometry(), new ShaderMaterial({
    uniforms: { fallTime, fallEnd, velocity, angles, resolution },
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
  }));
  points.name = "FingerboardDust";
  points.raycast = () => {};
  points.frustumCulled = points.visible = false;
  points.renderOrder = 4;
  points.onBeforeRender = renderer => { resolution.value = renderer.getCurrentViewport(viewport).w; };

  function bind(deck: Group) {
    deck.updateWorldMatrix(true, true);
    sampleDeck(deck, points.geometry);
    const materials = new Set<Material>();
    deck.traverse(part => {
      if (part instanceof Mesh) for (const material of [part.material].flat()) materials.add(material);
    });
    const restore = Array.from(materials, material => {
      const original = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        original.call(this, shader, renderer);
        Object.assign(shader.uniforms, { fallTime, fallEnd, worldToDeck });
        shader.vertexShader = "uniform mat4 worldToDeck; varying vec3 vDeck;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>", "#include <begin_vertex>\nvDeck = (worldToDeck * modelMatrix * vec4(position, 1.)).xyz;");
        shader.fragmentShader = sweep + "\nvarying vec3 vDeck;\n" + shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          if (fallTime > 0. && crumble(vDeck) >= 0.) discard;`);
      };
      material.needsUpdate = true;
      return () => {
        material.onBeforeCompile = original;
        material.needsUpdate = true;
      };
    });
    return () => {
      restore.forEach(release => release());
      points.geometry.dispose();
      points.material.dispose();
    };
  }

  function update(deck: Group, b: SkateBoard) {
    fallTime.value = b.fallTime;
    fallEnd.value = b.fallEnd;
    points.visible = b.fallTime > fall.start;
    if (!points.visible) return;
    deck.updateWorldMatrix(true, false);
    worldToDeck.value.copy(deck.matrixWorld).invert();
    points.position.copy(deck.position);
    velocity.value.set(b.vx, b.vy, b.vz);
    const direction = Math.sign(b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw));
    angles.value.set(b.roll, b.yaw, b.pitch, direction * fall.pitch);
    if (b.fallTime >= b.fallEnd) deck.visible = false;
  }

  return { points, bind, update };
}
