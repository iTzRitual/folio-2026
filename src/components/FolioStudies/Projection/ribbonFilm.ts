import { CONFIG } from "@/config/constants";
import { RIBBON as R } from "@/config/studyRibbon";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { filmSample } from "../Optic/photography";

const surface = `
uniform vec2 uAim;
uniform float uFlow;
varying vec3 vFilm;
varying vec2 vScreen;
varying float vHeight;
varying float vTurn;
`;

export const ribbonVertex = surface + `
uniform float uOffset;

void main() {
  float t = clamp(position.y + uOffset, -2., 2.);
  float x = position.x;
  float side = sign(t);
  float d = max(0., abs(t) - ${R.bend});
  float depth = ${R.perspective} * d * d / (d + .26);
  float scale = 1. / (1. + depth);
  float turn = 1. - scale;
  float sweep = side * turn * (${R.sweep} - .71 * turn + .035 * uAim.x);
  float lift = (abs(t) - d + d / (1. + ${R.gathering} * d)) * ${R.width / CONFIG.projectPreview.ASPECT};
  float bow = turn * scale * (${R.twist} * x - side * .27 * (x * x - .08));
  float flex = .018 * uFlow * sin(t * 4.4);
  vec2 p = vec2((x * ${R.width} + flex) * scale + sweep, side * lift + bow);
  vec4 world = modelMatrix * vec4(p, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz * (1. + depth), 1.);
  vHeight = world.y;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vFilm = vec3(x, t - uOffset, t);
  vTurn = turn;
}
`;

export const ribbonFragment = SWEEP_GLSL + surface + `
uniform sampler2D uSource;
uniform sampler2D uPoster;
uniform float uLive;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlDim;
const float uChange = 0.;

${filmSample}

float lobe(float d, float width) {
  float q = d / width;
  return exp2(-q * q);
}

vec3 prism(float d, float width, float spread) {
  vec3 q = (d + vec3(-spread, 0., spread)) / width;
  return exp2(-q * q);
}

void main() {
  vec2 p = vFilm.xy;
  float t = vFilm.z;
  float a = abs(t);
  vec2 px = max(fwidth(p), vec2(.0002));
  float rise = (vHeight - uCurlFoldY) / uCurlFadeEndRise;
  float alpha = (1. - smoothstep(${R.fade[0]}, ${R.fade[1]}, rise)) * (1. - uCurlDim);
  alpha *= 1. - smoothstep(1.59, 2., a);
  if (alpha < .001) discard;

  vec3 bg = themeSweptColor(vScreen);
  float day = smoothstep(.08, .73, bg.r);
  float x = p.x * clamp(3. * t, -1., 1.);
  float edge = .5 - abs(p.x);
  float seam = .5 - abs(p.y);
  float rim = 1. - smoothstep(.0, .012, edge);
  float lip = 1. - smoothstep(.0, .021, seam);
  float arc = a - .548 - .12 * x - .19 * x * x + sign(t) * (.048 * uAim.y + .09 * uFlow);
  float key = lobe(arc, .085);
  float spot = lobe(x + .24 - .21 * uAim.x, .135);
  vec3 tint = mix(vec3(.43,.75,1.), vec3(1.,.61,.39), smoothstep(-.4,.42,x));
  float cover = smoothstep(-.63 * px.x, .63 * px.x, edge);
  if (cover == 0.) {
    float halo = lobe(edge, .011) * (.18 + .45 * key + .17 * vTurn);
    gl_FragColor = vec4(mix(tint * .16, vec3(.016), day), halo * alpha);
  } else {
    vec2 normal = sign(p) * vec2(rim, lip);
    vec2 st = p * 1.018 + .5 - normal * vec2(.007, .009);
    vec2 split = normal * vec2(.003, .005) + vec2(.0016 * vTurn, .002 * key * sign(t));
    vec3 print = frame(uSource, uPoster, uLive, st, split, px);
    float curl = smoothstep(.405, .82, a);
    float shade = 1. - (.44 - .18 * day) * curl - .31 * vTurn;
    vec3 color = print * shade;
    color = mix(color, sRGBTransferOETF(vec4(bg, 1.)).rgb, (.39 + day * .22) * vTurn);
    float line = lobe(arc + .025, .009 + px.y * .32);
    float window = lobe(arc - .049, .029) * smoothstep(.48, .95, .73 - x);
    vec3 reflection = mix(tint, vec3(1.), .67) * (.21 * key + .14 * window + line * (.16 + .28 * spot));
    reflection += prism(arc + .045, .016, .014) * (.08 + .27 * spot);
    reflection += tint * lobe(arc - .56, .26) * .17;
    float bevel = lobe(edge - .002, .0014 + .32 * px.x);
    float glint = lobe(t - .23 * sign(p.x) - .18 * uAim.y + .34 * uFlow, .14);
    color *= 1. - .43 * rim - .29 * lip;
    color += reflection * (.96 - .42 * day);
    color += prism(edge - .006, .002, .0021) * (.11 + .24 * glint);
    color += tint * bevel * (.44 + .55 * glint + .31 * key);
    color += tint * lobe(seam - .009, .002 + px.y * .3) * (.15 + .35 * key);
    float join = smoothstep(.003, .005 + px.y * .66, seam);
    alpha *= cover * mix(.16, 1., join);
    gl_FragColor = sRGBTransferEOTF(vec4(clamp(color, 0., 1.), alpha));
  }
  #include <colorspace_fragment>
}
`;
