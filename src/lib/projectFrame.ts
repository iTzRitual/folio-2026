import { BufferGeometry, Float32BufferAttribute } from "three";
import { CONFIG } from "@/config/constants";

const film = CONFIG.projectPreview;
const edge = CONFIG.projectFlight;

export function createProjectFrame(width: number) {
    const radius = film.CORNER_RADIUS_MULT / film.ASPECT;
    const rect = [.5 - radius, .5 / film.ASPECT - radius];
    const contour: number[][] = [];
    for (let k = 0; k < 4; k++) {
        const x = k === 0 || k === 3 ? rect[0] : -rect[0];
        const y = k < 2 ? rect[1] : -rect[1];
        for (let i = 0; i <= 6; i++) {
            const angle = (k + i / 6) * Math.PI / 2;
            contour.push([x, y, Math.cos(angle), Math.sin(angle)]);
        }
        const count = k % 2 ? film.BEND_SEGMENTS_Y : film.BEND_SEGMENTS_X;
        for (let i = 1; i < count; i++) {
            const t = 1 - 2 * i / count;
            contour.push(k % 2 ? [x, y * t, Math.sign(x), 0] : [x * t, y, 0, Math.sign(y)]);
        }
    }

    const profile = [[-.25, 0], [.45, 0], [.86, .08], [1, .24], [1, .76], [.86, .92], [.45, 1]];
    const count = contour.length;
    const positions = [], uvs = [], indices = [];
    for (const [step, depth] of profile) {
        const r = radius + edge.LIP * step;
        const start = positions.length / 3;
        for (const [x, y, nx, ny] of contour) {
            positions.push(width * (x + nx * r), width * (y + ny * r), -width * depth * edge.DEPTH);
            uvs.push(x + radius * nx, (y + radius * ny) * film.ASPECT);
        }
        if (!start) continue;
        for (let i = 0; i < count; i++) {
            const a = start + i;
            const b = start + (i + 1) % count;
            indices.push(a - count, a, b - count, b - count, a, b);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}

export const frameVertex = `
uniform vec2 uPreviewBend;
varying vec3 vFilmPosition;
varying vec3 vNormalView;
varying vec2 vFace;

void main() {
  vec3 p = position;
  p.xy += uPreviewBend * cos(uv.yx * 3.14159265);
  vec3 world = (modelMatrix * vec4(p, 1.)).xyz;
  vFilmPosition = vec3(world.xy, cameraPosition.z - world.z);
  vNormalView = normalMatrix * normal;
  vFace = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}
`;

export const filmVisibility = `
uniform vec4 uFilmBox;
uniform vec4 uFilmFold;
varying vec3 vFilmPosition;

float filmVisibility() {
  vec2 screen = vFilmPosition.xy * (uFilmFold.z / max(.001, vFilmPosition.z));
  vec2 local = (screen - uFilmBox.xy) / uFilmBox.z;
  float clearTop = 1.0 - smoothstep(uFilmFold.x, uFilmFold.y, screen.y);
  float clearSide = smoothstep(-.69, -.55, local.x);
  float clearText = 1.0 - smoothstep(.34, uFilmFold.w, abs(local.y));
  return clearTop * clearSide * clearText;
}
`;

export const frameFragment = `
${filmVisibility}
uniform vec3 uFilmTint;
uniform vec2 uFilmLight;
uniform float uOpacity;
varying vec3 vNormalView;
varying vec2 vFace;

void main() {
  vec3 n = normalize(vNormalView);
  vec3 reflection = reflect(vec3(0., 0., -1.), n);
  float softbox = dot(reflection, normalize(vec3(-.25, .6, .75)));
  float band = abs(reflection.y * .38 + vFace.y + vFace.x * .27 - uFilmLight.x * .54);
  float highlight = .13 + .21 * (1. - smoothstep(.05, .6, abs(vFace.x - .27 * uFilmLight.x)));
  float gloss = highlight * smoothstep(.54, 1., softbox) + .34 * (1. - smoothstep(.0, .13, band));
  float rim = 1. - abs(n.z);
  vec3 metal = vec3(.016, .018, .022) + uFilmTint * (.04 + .14 * rim);
  vec3 light = mix(uFilmTint, vec3(1.), .68);
  gl_FragColor = vec4(metal + light * gloss, uOpacity * filmVisibility());
  #include <colorspace_fragment>
}
`;
