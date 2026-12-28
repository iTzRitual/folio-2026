import { CORNER } from "@/config/studyCorner";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { filmSample } from "../../Optic/photography";

const F = CORNER.film;

const common = `
uniform float uPhase;
uniform vec2 uAim;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vFace;
varying vec3 vRound;
varying float vY;
varying vec2 vCap;
varying vec2 vScreen;
varying float vHeight;
const float aspect = ${F.aspect};
const float pi = 3.14159265;
`;

export const vertex = common + `
mat2 spin(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c);
}

void main() {
  float arc = sin(pi * uPhase);
  float load = arc * arc;
  vec3 core = clamp(position / .66666667, -1., 1.);
  vec3 bevel = normalize(position - core * .66666667);
  vec3 radius = mix(${F.radius}, ${F.round}, load) * vec3(1., .73, 1.);
  vec3 halfSize = .5 * vec3(aspect, 1., aspect);
  vec3 p = core * (halfSize - radius) + radius * bevel;
  vec3 n = normalize(bevel / radius);
  vFace = normal;
  vRound = bevel;
  vCap = p.xz / aspect + .5;
  vY = p.y;

  float y = p.y;
  float waist = 1. - load * .105 * (1. - 4. * y * y);
  float shear = ${F.twist} * arc;
  float yaw = uPhase * pi * .5 + shear * (y - .125 + .5 * y*y) - uAim.x * .026;
  float slope = shear * (1. + y);
  float pitch = ${F.pitch} * load + .025 * uAim.y;
  n.y = n.y * waist - slope * waist * dot(n.xz, vec2(-p.z,p.x)) - .84 * load * y * dot(n.xz, p.xz);
  p.xz = spin(yaw) * p.xz * waist;
  n.xz = spin(yaw) * n.xz;
  p.yz = spin(pitch) * p.yz;
  n.yz = spin(pitch) * n.yz;
  p *= 1. - ${F.retreat} * load;
  p.z -= halfSize.z;
  p.y += .083 * load + .018 * uAim.y;
  p.x -= .019 * uAim.x;
  float lens = 1. - p.z / ${F.distance};
  vec4 world = modelMatrix * vec4(p.xy / lens, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz * lens, 1.);
  vHeight = world.y;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vView = vec3(-p.xy, ${F.distance} - p.z);
  vNormal = normalize(n);
}
`;

export const fragment = SWEEP_GLSL + common + `
uniform sampler2D uLeft;
uniform sampler2D uRight;
uniform sampler2D uMovie;
uniform vec2 uLive;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlDim;
const float uChange = 0.;
${filmSample}

float band(float x, float width) {
  x /= width;
  return exp2(-x*x);
}

vec3 printColor(sampler2D source, float live, vec2 st, vec2 split, vec2 px) {
  if (live > 0.) return frame(uMovie, source, live, st, split, px);
  return frame(source, source, 0., st, split, px);
}

vec2 filmUV(float x, float side, float arc, float inset) {
  vec2 p = vec2(x - .5, vY);
  vec2 st = .5 + p * (1.061 - .052 * arc - inset);
  st.y += .037 * arc * (p.x - .5 + side) * (1. - 4. * p.y * p.y);
  return st;
}

vec3 lid(vec3 sky, float day) {
  vec2 p = vCap;
  float depth = 1. - max(p.x, p.y);
  float divide = smoothstep(-.28,.28,p.x-p.y);
  vec3 a = textureLod(uLeft,vec2(p.x,.91 - .72 * depth),6.).rgb;
  vec3 b = textureLod(uRight,vec2(1.-p.y,.91 - .72 * depth),6.).rgb;
  vec3 reflected = sRGBTransferOETF(vec4(mix(a,b,divide),1.)).rgb;
  float light = p.x - .53 * p.y - .30 + .16 * uAim.x + .55 * (uPhase-.5);
  vec3 glass = mix(reflected, sky, .24 + .38 * smoothstep(.08,.75,depth));
  float window = smoothstep(-.42,.09,light) * (1.-smoothstep(.09,.16,light));
  return glass * (.37 + .46 * band(depth,.18) + .23 * day)
       + (.04 + .14 * window + .13 * band(light-.134,.018)) * (1. - .43 * day);
}

void main() {
  float rise = (vHeight-uCurlFoldY) / uCurlFadeEndRise;
  float alpha = (1. - smoothstep(.0,.8,rise)) * (1. - uCurlDim);
  if (alpha < .001) discard;
  float arc = sin(pi * uPhase);
  vec3 sky = sRGBTransferOETF(vec4(themeSweptColor(vScreen),1.)).rgb;
  float day = smoothstep(.26,.85,sky.r);
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vView);
  vec3 r = reflect(-eye, n);
  float facing = clamp(dot(eye, n),0.,1.);
  float grazing = 1. - facing;
  alpha *= smoothstep(0.,max(.095,1.12*fwidth(facing)),facing);
  float fillet = 2. * abs(vRound.x * vRound.z);
  float crown = abs(vRound.y);
  float roundness = max(fillet, crown);
  float seam = pow(fillet, 5.);
  float angle = vRound.x - vRound.z;
  float pivot = 1.36 * (1. - smoothstep(.0,.21,uPhase) - smoothstep(.79,1.,uPhase));
  float aa = max(.013, 1.15 * fwidth(angle));
  float side = smoothstep(pivot-aa,pivot+aa,angle);
  if (vFace.x < -.5) side = 0.;
  if (vFace.z < -.5) side = 1.;
  float inset = .012 * roundness + .028 * seam * arc;
  vec2 a = filmUV(vCap.x, 0., arc, inset);
  vec2 b = filmUV(1. - vCap.y, 1., arc, inset);
  vec2 split = (.0015 * roundness + .0031 * seam * arc) * vec2(1.,.35);
  vec2 leftPx = min(fwidth(a), .008);
  vec2 rightPx = min(fwidth(b), .008);
  vec3 image = vec3(0.);
  if (abs(vFace.y) > .5 && arc > .48) {
    image = lid(sky, day);
  } else {
    if (side < 1.) image = printColor(uLeft, uLive.x, a, split * sign(a-.5), leftPx);
    if (side > 0.) image = mix(image, printColor(uRight, uLive.y, b, split * sign(b-.5), rightPx), side);
    image *= 1. - .43 * grazing * arc - .23 * grazing * grazing;
    image = mix(image, sky, (.05 + .10 * day) * grazing * grazing);
    if (crown > .3) image = mix(image, lid(sky,day), smoothstep(.30,.75,crown) * smoothstep(.18,.48,arc));
  }
  float light = r.x + .21 * r.y + .24 * uAim.x + .11 * arc;
  float pane = band(light-.52,.19) * smoothstep(-.3,.55,r.z);
  float glint = band(light-.32,.024) * smoothstep(-.15,.45,r.z);
  float shine = band(r.y-.55,.27) * band(light+.42,.67);
  vec3 tone = mix(vec3(.64,.81,1.),vec3(1.,.94,.83),smoothstep(-.6,.6,r.y));
  float rim = pow(grazing, 4.) * (.36 + .36 * day) * (1. - .48 * crown * arc);
  float ridge = .23 * pane + .43 * glint + .18 * shine;
  float shoulder = 1. - smoothstep(.32,.68,crown);
  float reflection = band(angle - .21 + .29*vY - .29*uAim.x + .58*(uPhase-.5), .082);
  float line = shoulder * reflection * fillet * arc;
  float strength = rim + .24 * line + .035 * roundness;
  strength += ridge * (.14 * arc + roundness * (.34 + .66 * arc)) * (1. - .47 * crown * arc);
  image += tone * strength * (1. - image * .57);
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image,0.,1.), alpha));
  #include <colorspace_fragment>
}
`;
