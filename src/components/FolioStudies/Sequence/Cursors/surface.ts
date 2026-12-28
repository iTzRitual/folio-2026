import { Color, MathUtils, Vector2, Vector4, type Texture } from "three";
import { CONFIG } from "@/config/constants";
import { CURSORS } from "@/config/studyCursors";
import { projectsData } from "@/data/content";
import { curlUniforms } from "@/lib/detailsCurl";
import { sweepUniforms, SWEEP_GLSL } from "@/lib/themeSweep";
import { filmSample } from "../../Optic/photography";
import { clip } from "../../Optic/reel";
import type { Gesture, Grid } from "./motion";

const { layout: L, motion: M, hands } = CURSORS;
const { lerp, clamp, smoothstep } = MathUtils;

export function createSurface() {
  const sheets = projectsData.map(({ slug }) => ({
    uAnchors: { value: new Vector2(...CURSORS.projects[slug].grips) },
    ...curlUniforms,
    ...sweepUniforms,
    uPoster: { value: null as Texture | null },
    uSource: { value: null as Texture | null },
    uLive: { value: 0 },
    uSize: { value: new Vector2() },
    uCrop: { value: new Vector4() },
    uBow: { value: new Vector2() },
    uGrip: { value: new Vector2() },
    uTop: { value: new Color(hands[0].color) },
    uBottom: { value: new Color(hands[1].color) },
    uOpen: { value: 0 },
  }));
  let playing: ReturnType<typeof clip> | undefined;

  function stop() {
    playing?.dispose();
    playing = undefined;
  }

  function paint(gesture: Gesture, grid: Grid, posters: Record<string, Texture>, active: number,
    time: number, dt: number, reduced: boolean) {
    if (playing && (reduced || (playing.index !== active && time >= M.video))) stop();
    const still = posters[projectsData[active].preview];
    if (!playing && !reduced && time >= M.video && still) playing = clip(active, still);
    sheets.forEach((sheet, i) => {
      const { width, height, weight, bow, grip, edges } = gesture.panels[i];
      const poster = posters[projectsData[i].preview];
      const player = playing?.index === i ? playing : undefined;
      sheet.uPoster.value = poster;
      sheet.uSource.value = player?.sample(dt) ?? poster;
      sheet.uLive.value = player ? player.live * smoothstep(weight, .38, 1) : 0;
      const [x, y, zoom] = CURSORS.projects[projectsData[i].slug].crop;
      const open = (edges[0] + edges[1]) * .5;
      const fit = width / (height * CONFIG.projectPreview.ASPECT);
      const scale = lerp(zoom, 1, open);
      const w = Math.min(1, fit) / scale;
      const h = Math.min(1, 1 / fit) / scale;
      sheet.uCrop.value.set(clamp(x, w / 2, 1 - w / 2), clamp(y, h / 2, 1 - h / 2), w, h);
      sheet.uOpen.value = open;
      sheet.uSize.value.set(width / grid.em, height / grid.em);
      sheet.uBow.value.fromArray(bow).multiplyScalar(grid.height / grid.em);
      sheet.uGrip.value.fromArray(grip);
    });
  }

  return { sheets, paint, stop };
}

export const panelVertex = `
varying vec2 vUV;
varying vec2 vScreen;
varying float vHeight;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * viewMatrix * world;
  vHeight = world.y;
  vUV = uv;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
}
`;

export const panelFragment = SWEEP_GLSL + `
varying vec2 vUV;
varying vec2 vScreen;
varying float vHeight;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlBottomY;
uniform float uCurlFadeEndDrop;
uniform float uCurlDim;
uniform sampler2D uPoster;
uniform sampler2D uSource;
uniform float uLive;
uniform vec2 uSize;
uniform vec4 uCrop;
uniform vec2 uBow;
uniform vec2 uGrip;
uniform vec2 uAnchors;
uniform vec3 uTop;
uniform vec3 uBottom;
uniform float uOpen;
const float uChange = 0.;
${filmSample}

float rounded(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + r;
  return length(max(q, vec2(0.))) + min(0., max(q.x, q.y)) - r;
}

void main() {
  vec2 p = (vUV - .5) * (uSize + 1.);
  vec2 st = p / uSize + .5;
  float lift = (vHeight-uCurlFoldY) / uCurlFadeEndRise;
  float low = (uCurlBottomY-vHeight) / uCurlFadeEndDrop;
  float fade = (1. - smoothstep(-.075,.71,max(lift, low))) * (1. - uCurlDim);
  vec2 dx = st.x - uAnchors;
  vec2 lag = uBow * (1. - exp2(-dx*dx*24.));
  float radius = min(${L.radius}, .23 * min(uSize.x, uSize.y));
  vec2 mask = p;
  mask.y += mix(-lag.y, lag.x, st.y);
  float edge = rounded(mask, uSize * .5, radius);
  float aa = max(fwidth(p.x), .001);
  float alpha = 1. - smoothstep(-aa, 0., edge);
  bool top = p.y > 0.;
  float x = top ? dx.x : dx.y;
  float grip = top ? uGrip.x : uGrip.y;
  vec3 ink = top ? uTop : uBottom;
  float pin = rounded(vec2(x*uSize.x, abs(p.y)-uSize.y*.5), vec2(.80,.164), .164);
  float outside = grip * (1. - smoothstep(.058, .058+aa, pin));
  if (fade * (alpha + outside) < .001) discard;
  vec2 pos = uCrop.xy + (st - .5) * uCrop.zw;
  vec3 image = frame(uSource,uPoster,uLive,clamp(pos,.001,.999),vec2(0.),fwidth(pos));
  vec3 bg = sRGBTransferOETF(vec4(themeSweptColor(vScreen),1.)).rgb;
  image = mix(image, bg, (1. - uOpen) * ${M.dim});
  vec3 color = sRGBTransferEOTF(vec4(image,1.)).rgb;
  float rim = smoothstep(-aa*1.7,-aa*.65,edge);
  float tension = min(1., (uBow.x+uBow.y)*.65);
  color = mix(color, mix(uBottom,uTop,smoothstep(.15,.85,st.y)), rim * grip * (.24 + .68*tension));
  color = mix(color, vec3(1.), outside);
  color = mix(color, ink, grip * (1.-smoothstep(-aa*.5,aa*.5,pin)));
  gl_FragColor = vec4(color, max(alpha,outside) * fade);
  #include <colorspace_fragment>
}
`;
