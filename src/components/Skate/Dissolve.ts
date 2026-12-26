import {
  BufferAttribute, BufferGeometry, Color, Group, Material, MathUtils, Matrix4, Mesh, Points, ShaderMaterial, Uniform, Vector4,
} from "three";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { BOARD_LENGTH } from "@/lib/skate/park";
import type { SkateBoard } from "@/lib/skate/ride";
import type { SkateSession } from "@/lib/skate/session";

const { fall, ride } = SKATE;
const { width, length } = CONFIG.workstation.SKATEBOARD_SIZE;
const dustWidth = BOARD_LENGTH * width / length;
const palette = ["#646875", "#d7b897", "#b2b7c8", "#dbfd61"].map(color => new Color(color));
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
  uniform vec4 motion;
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
    vec3 startSpeed = motion.xyz + vec3(0., motion.w * age, 0.);
    p -= (motion.xyz + startSpeed) * .5 * age;
    float slip = (1. - exp(-age * 9.)) / 9.;
    p += startSpeed * slip * vec3(.84,.52,.84);
    vec3 wind = grain.xyz - .5;
    wind.xz = turn(life * 2.5) * wind.xz;
    p += (wind + vec3(.17, .35, -.08)) * age * ${fall.drift};
    vec4 view = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * view;
    float scale = resolution * length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] / max(.001, -view.z);
    float fade = 1. - smoothstep(.18, 1., life);
    float diameter = min(.00128 * scale, ${fall.maxFlakePixels.toFixed(1)});
    gl_PointSize = max(1., diameter * (.28 + grain.w * .72) * sqrt(fade));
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

function dustGeometry() {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(fall.flakes * 3);
  const tints = new BufferAttribute(new Uint8Array(fall.flakes * 3), 3, true);
  const grains = new Uint8Array(fall.flakes * 4);
  for (let i = 0; i < fall.flakes; i++) {
    const x = (i + Math.random()) / fall.flakes * 2 - 1;
    const lip = Math.max(0, Math.abs(x) - .7) / .3;
    positions[i * 3] = x * BOARD_LENGTH * .5;
    positions[i * 3 + 1] = (.056 * lip ** 2 - .08 * Math.random() ** 3) * BOARD_LENGTH;
    positions[i * 3 + 2] = (Math.random() - .5) * dustWidth * (1 - .5 * lip ** 4);
    const t = Math.random();
    const tint = palette[t < .35 ? 0 : t < .66 ? 1 : t < .92 ? 2 : 3];
    tints.setXYZ(i, tint.r, tint.g, tint.b);
  }
  for (let i = 0; i < grains.length; i++) grains[i] = Math.random() * 256;
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("tint", tints);
  geometry.setAttribute("grain", new BufferAttribute(grains, 4, true));
  return geometry;
}

export function deckDissolve() {
  const fallTime = new Uniform(0);
  const fallEnd = new Uniform<number>(fall.end);
  const worldToDeck = new Uniform(new Matrix4());
  const motion = new Uniform(new Vector4());
  const angles = new Uniform(new Vector4());
  const resolution = new Uniform(1);
  const viewport = new Vector4();
  const points = new Points(dustGeometry(), new ShaderMaterial({
    uniforms: { fallTime, fallEnd, motion, angles, resolution },
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
  }));
  points.name = "FingerboardDust";
  points.raycast = () => {};
  points.frustumCulled = points.visible = false;
  points.renderOrder = 4;
  points.onBeforeRender = renderer => { resolution.value = renderer.getCurrentViewport(viewport).w; };

  function bind(deck: Group) {
    const materials = new Set<Material>();
    deck.traverse(part => {
      if (part instanceof Mesh) for (const material of [part.material].flat()) materials.add(material);
    });
    const restore = Array.from(materials, material => {
      const original = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        original.call(this, shader, renderer);
        Object.assign(shader.uniforms, { fallTime, fallEnd, worldToDeck });
        shader.vertexShader = "uniform float fallTime; uniform mat4 worldToDeck; varying vec3 vDeck;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>", `#include <begin_vertex>
          vDeck = fallTime > 0. ? (worldToDeck * (modelMatrix * vec4(position, 1.))).xyz : vec3(0.);`);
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

  function update(deck: Group, b: SkateBoard, rebuild: SkateSession["rebuild"]) {
    const rewind = rebuild.remaining / fall.rebuild;
    const end = rewind ? rebuild.end : b.fallEnd;
    const time = rewind ? fall.start + (end - fall.start) * rewind + fall.life * rewind ** 5 : b.fallTime;
    fallTime.value = time;
    fallEnd.value = end;
    points.visible = time > fall.start && time < end + fall.life;
    if (time >= end) deck.visible = false;
    if (!points.visible) return deck.visible ? 1 : 0;
    if (deck.visible) {
      deck.updateWorldMatrix(true, false);
      worldToDeck.value.copy(deck.matrixWorld).invert();
    }
    points.position.copy(deck.position);
    if (rewind) {
      motion.value.set(0, -fall.gatherSpeed, 0, 0);
      angles.value.set(b.roll, b.yaw, b.pitch, 0);
    } else {
      motion.value.set(b.vx, b.vy, b.vz, ride.gravity);
      const direction = Math.sign(b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw));
      angles.value.set(b.roll, b.yaw, b.pitch, direction * fall.pitch);
    }
    return 1 - MathUtils.smoothstep(time, fall.start, end);
  }

  return { points, bind, update };
}
