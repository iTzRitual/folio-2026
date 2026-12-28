import { SPACE } from "@/config/studySpace";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { radiance } from "../environment";

const { mapEm, mapWidth, mapHeight, seam } = SPACE.glass;

export const vertex = `
uniform vec2 uBounds;
varying vec3 vNormal;
varying vec3 vPoint;
varying vec2 vScreen;

void main() {
  vec4 point = modelViewMatrix * vec4(position, 1.);
  vec4 clip = projectionMatrix * point;
  clip.xy *= point.z / modelViewMatrix[3].z;
  gl_Position = clip;
  vScreen = clip.xy / clip.w * .5 + .5;
  vPoint = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
  vPoint.y -= uBounds.y;
  vPoint /= uBounds.x;
  vNormal = normalMatrix * normal;
}
`;

export const silver = SWEEP_GLSL + `
varying vec3 vNormal;
varying vec3 vPoint;
varying vec2 vScreen;
uniform sampler2D uEnvironment;
uniform sampler2D uLetters;
uniform vec2 uLight;
uniform float uTime;
uniform float uMotion;
uniform float uPresence;
uniform vec2 uBeam;

${radiance}

float strip(float d, float edge, float blur) {
  return 1. - smoothstep(edge, edge + blur, abs(d));
}

vec3 softboxes(vec3 r) {
  float arc = r.y - r.x * .29;
  float rim = smoothstep(.3, .92, -r.z) * smoothstep(-.86, .45, r.y);
  float roof = strip(arc - .74, .034, .23) * smoothstep(-.47, .45, r.z);
  float line = strip(arc - .88, .012, .032) * smoothstep(-.4,.2,r.z);
  float edge = strip(r.x + .24 * r.y - .46, .018, .096) * smoothstep(.1,.45,-r.z);
  float floorLight = strip(arc + .74, .02, .16) * smoothstep(-.75,.65,-r.x);
  return vec3(.79,.89,1.) * (roof + 1.8 * line)
    + vec3(.66,.8,1.) * (edge * 1.8 + rim * .55)
    + vec3(.26,.41,.76) * floorLight;
}

float letters(vec2 position) {
  vec2 uv = vec2(position.x + ${seam.toFixed(2)}, position.y) * vec2(${mapEm / mapWidth}, ${mapEm / mapHeight});
  uv.y += .5;
  return texture2D(uLetters, uv).a;
}

vec3 inscription(vec3 r, vec3 point) {
  vec2 arc = vec2(atan(r.x, r.z), asin(clamp(r.y, -.99, .99)));
  vec2 uv = vec2(point.x, point.y - .235) * vec2(3.85, 4.26) + (arc - vec2(0., .52)) * .257;
  uv.x -= uLight.x * mix(.43, .23, smoothstep(-.65,.65,uLight.x));
  uv.y -= .21 * uLight.y;
  uv.y += .13 * uv.x + .19 * uv.x * uv.x;
  float row = floor(point.y * 117.);
  float phase = sin(row * 61.1 + floor(uTime * 12.) * 1.71);
  float signal = uMotion * smoothstep(.987, 1., phase);
  uv.x += .048 * signal;
  float ink = letters(uv);
  vec2 scatter = vec2(.012 + .027 * signal, .006);
  vec3 print = vec3(letters(uv - scatter), ink, letters(uv + scatter));
  float edge = smoothstep(-.87,.21,r.z);
  float sweep = strip(point.x - .166 * uLight.x, .034, .168);
  float power = .34 + .35 * abs(uLight.x);
  float flank = smoothstep(-.22,.22,uv.x);
  vec3 temperature = mix(vec3(1.,.945,.84),vec3(.78,.917,1.),flank);
  float energy = .053 + power * sweep;
  edge = mix(edge, .78 + .22 * edge, flank);
  energy *= mix(.92, 1.23, flank);
  energy *= .65 + .35 * smoothstep(-.12,.34,r.y - .16 * r.x);
  return print * energy * edge * temperature;
}

vec3 polishedGlass() {
  vec3 p = vPoint;
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vec3(-p.xy * .31, 1.));
  float facing = clamp(dot(eye, n), 0., 1.);
  float fresnel = pow(1. - facing, 3.);
  vec3 r = reflect(-eye, n);
  vec3 ray = refract(-eye, n, .66);
  vec3 back = normalize(p + ray * (.54 + .25 * facing));
  vec3 inner = reflect(ray, back);
  vec3 bg = themeSweptColor(vScreen);
  float paper = smoothstep(.08, .73, bg.r);
  float sky = smoothstep(-.44, 1., n.y + p.y * .59);
  float depth = smoothstep(-.24, .26, p.z);
  float socket = smoothstep(-.06,.13,p.z) * (.22 + .78 * smoothstep(-.8, .45, n.y));
  vec3 body = mix(vec3(.002,.003,.006), vec3(.012,.019,.04), sky);
  body += bg * vec3(.21,.26,.33) * (.12 + sky);
  body += softboxes(inner) * vec3(.066,.104,.168) + environment(inner) * vec3(.04,.058,.081);
  float cut = inner.y + .28 * inner.x - .42;
  vec3 prism = 1. - smoothstep(.014,.104,abs(cut + vec3(.027,0.,-.027)));
  body += prism * vec3(.11,.18,.26) * smoothstep(-.18,.85,inner.z);
  vec3 city = environment(r);
  vec3 key = softboxes(r) * (.31 + .74 * fresnel) + (.16 + .28 * fresnel) * city * city;
  float sweep = r.x + .24 * r.y - .84 * uLight.x;
  float glint = strip(sweep, .018, .12) * strip(r.y, .26, .37);
  key += vec3(.64,.8,1.) * glint * (.11 + .42 * abs(uLight.x));
  vec3 color = (body + key) * mix(.05,.97,depth * socket) + fresnel * vec3(.14,.21,.31);
  float crown = smoothstep(.61,.96,n.y - .38 * n.x) * smoothstep(.06,.32,p.y);
  color += vec3(.112,.189,.35) * (1. - .67 * paper) * crown;
  float cheek = max(0., dot(n, normalize(vec3(-.72,.59,.22))));
  color += vec3(.046,.063,.11) * pow(cheek, 1.8) * depth;
  float side = r.x - r.y * .36 - .74;
  vec3 flare = 1. - smoothstep(.013, .079, abs(side + vec3(.025,0.,-.025)));
  color += flare * vec3(.38,.57,.79) * smoothstep(.12,.57,r.z) * (.12 + socket);
  float pane = strip(p.y + p.x * .14 - .237, .03, .17);
  float sweepWeight = strip(p.x + p.y * .32 - .19 * uLight.x - .084, .016, .15);
  float ghost = letters(vec2(p.x + .23 * ray.x, .13 - p.y + .22 * ray.y) * 4. - uLight * .39);
  color *= 1. - .67 * pane * (1. - paper);
  color += vec3(.15,.24,.38) * ghost * (.21 + sweepWeight) * depth;
  color += vec3(.095,.16,.28) * sweepWeight * (.18 + .82 * pane);
  color += vec3(.33,.51,.73) * strip(inner.x + .15 * inner.y - .46 * uLight.x, .01, .064) * fresnel;
  vec3 ink = inscription(r, p);
  float transmission = smoothstep(-.22, .37, p.z) * (.031 + .118 * facing) * socket;
  vec3 lightGlass = mix(color, bg * vec3(.86,.917,.98), transmission + .034);
  lightGlass *= 1. - .68 * fresnel;
  color = mix(color + ink, lightGlass * (1. - min(vec3(.94), ink * 1.15)), paper);
  if (uBeam.y < 1.) {
    float halfWidth = .51 * uBeam.x;
    float halfHeight = .005 + .58 * (1. - pow(1. - uBeam.y, 1.55));
    float bend = 4. * uBeam.y * (1. - uBeam.y);
    float d = abs(p.y) - halfHeight + bend * (.27 * p.x * p.x - .041 * p.z);
    float lineX = p.x + ${SPACE.glass.offsetX} + .055 * (1. - uBeam.x);
    float edge = smoothstep(-.003, .035, halfWidth - abs(lineX)) * (1. - smoothstep(-.007, .01, d));
    float phosphor = strip(d, .003, .016) + .29 * strip(d, .016, .096);
    float raster = .5 + .5 * cos(p.y * 396.);
    color *= 1. - .22 * raster * (1. - uBeam.y);
    vec3 beam = mix(vec3(.54,.79,1.15), vec3(.08,.26,.56), paper);
    color = mix(bg, color + (beam - paper * color) * phosphor, edge * smoothstep(0., .08, uBeam.x));
  }
  return mix(bg, color, uPresence);
}
`;

export const fragment = silver + `
void main() {
  gl_FragColor = vec4(polishedGlass(), 1.);
  #include <colorspace_fragment>
}
`;
