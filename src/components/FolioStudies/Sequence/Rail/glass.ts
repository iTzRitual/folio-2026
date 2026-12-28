import { RAIL } from "@/config/studyRail";
import { SWEEP_GLSL } from "@/lib/themeSweep";

const common = `
uniform vec4 uPlate;
uniform vec3 uLane;
uniform float uOffset;
uniform float uSpeed;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlBottomY;
uniform float uCurlFadeEndDrop;
uniform float uCurlDim;
varying vec2 vUV;
varying vec2 vScreen;
varying float vHeight;
varying float vGlass;
varying float vX;
#ifdef FOLDED
uniform vec2 uAim;
uniform vec3 uFoldStart;
uniform vec3 uFoldEnd;
varying vec4 vFold;
#endif
`;

export const railVertex = common + `
void main(){
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
#ifdef FOLDED
  vec3 start = uFoldStart;
  vec3 finish = uFoldEnd;
  float t = .5 + p.x / uLane.x;
  float speed = abs(uSpeed);
  float span = finish.x - start.x;
  float projection = mix(start.y, finish.y, t);
  float x = mix(start.x, finish.x, t * finish.y / projection);
  float crease = finish.y - start.y;
  float wave = cos(3.141593 * p.y);
  float glass = 1. - smoothstep(.28, 1., span);
  float arch = sin(3.141593 * t);
  float bow = arch * (.042 * glass + speed * .085);
  float nose = 1. - smoothstep(.38, 1., abs(x));
  float swing = (1. - speed * .86) * uAim.x;
  float worldX = uLane.x * x;
  p.x = worldX + uSpeed * nose * (wave * .19 - .075 - .086 * p.y);
  p.y = p.y * (projection + bow) + mix(start.z, finish.z, t);
  p.y += .074 * nose * uSpeed * sin(4.2*x);
  p.y += .017 * uAim.y * (1.-projection) * (1.+swing*x);
  vec4 world = modelMatrix * vec4(p, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz / max(.44,projection + bow), 1.);
  vHeight = world.y;
  vUV = uv;
  vGlass = glass * .36 + speed * (.22 + .66*glass);
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vX = x;
  vFold = vec4(glass, crease, t, p.y);
#else
  float x = uOffset * uLane.x + p.x;
  float side = smoothstep(.34, 1.53, abs(x / uLane.x));
  float distance = abs(uSpeed);
  float sweep = cos(3.141593 * p.y);
  float lag = uSpeed * uLane.z * (1.36 * sweep - .46 + .25 * p.y);
  float arc = exp(-1.85 * x*x);
  float edge = 1. - arc;
  float lift = distance * edge * (.115 + .076 * cos(x * 2.8));
  p.y = p.y * (1. - lift - side * uLane.y);
  p.y += .068 * distance * (arc - .38) + .038 * uSpeed * sin(1.95*x);
  p.x = x + lag * (.72 + .28 * arc);
  vec4 world = modelMatrix * vec4(p, 0., 1.);
  vec4 eye = viewMatrix * world;
  float depth = .17 * distance * edge + .035 * side;
  gl_Position = projectionMatrix * vec4(eye.xyz * (1. + depth), 1.);
  vHeight = world.y;
  vUV = uv;
  vGlass = distance * (edge + .3);
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vX = x / uLane.x;
#endif
}
`;

export const railFragment = SWEEP_GLSL + common + `
uniform vec4 uCrop;
uniform sampler2D uPoster;
void main(){
  vec2 p = vUV - .5;
  float corner = min(${RAIL.surface.rounding}, min(uPlate.z,uPlate.w)*.083);
  vec2 q = (abs(p)-.5) * uPlate.zw + corner;
  float edge = corner - length(max(q, vec2(0.))) - min(0.,max(q.x, q.y));
  float aa = max(fwidth(edge), .0004);
  float lift = (vHeight-uCurlFoldY) / uCurlFadeEndRise;
  float low = (uCurlBottomY-vHeight) / uCurlFadeEndDrop;
  float alpha = smoothstep(0., aa, edge) * (1.-smoothstep(-.075,.71,max(lift, low))) * (1.-uCurlDim);
  if (alpha < .001) discard;
  float side = smoothstep(.49, 1.36, abs(uOffset));
  float shift = .023 * clamp(uOffset, -1., 1.) + uSpeed * .052;
  vec2 local = p;
  local.x += shift * (1. - 4. * p.x*p.x);
#ifdef FOLDED
  local.x *= 1. - .41 * vFold.x;
  local.y *= 1. - .048 * vFold.x;
#endif
  local *= 1. - .046*vGlass;
  vec2 pos = uCrop.xy + local * uCrop.zw;
  vec2 aberration = vec2(uSpeed * .005 * (vGlass+.18) + sign(vX) * .001 * vGlass, .0014 * vGlass);
  vec3 image = texture2D(uPoster, pos).rgb;
  if (vGlass > .025) {
    image.r = texture2D(uPoster, pos + aberration).r;
    image.b = texture2D(uPoster, pos - aberration).b;
  }
  image = sRGBTransferOETF(vec4(image, 1.)).rgb;
  vec3 ground = sRGBTransferOETF(vec4(themeSweptColor(vScreen), 1.)).rgb;
#ifdef FOLDED
  float fold = vFold.x;
  float y = vFold.w;
  float t = vFold.z;
  float orientation = vFold.y;
  float move = abs(uSpeed);
  float valley = mix(1.-t, t, 1. - smoothstep(-.21,.21,orientation));
  float shade = fold * (.11 + .41 * valley * valley);
  float rim = min(t, 1.-t);
  float gleam = exp2(-65. * rim);
  float angle = t + y * (.16 - uAim.y*.2) - .5 + orientation;
  angle += .24 * uAim.x - .36 * uSpeed;
  float reflection = (exp2(-49. * angle * angle) + .19 * exp2(-5.4 * angle * angle));
  float proximity = 1. - smoothstep(.08,.38,abs(vX-uAim.x));
  float shine = (.045 + proximity * .077) * fold + move * .106;
  vec3 light = mix(vec3(.64,.82,1.),vec3(1.,.75,.52),smoothstep(.0,.32,angle));
  image = mix(image, ground, shade * .74);
  image *= 1. - shade * .48;
  image += light * shine * (reflection + .74 * gleam);
  image += vec3(.82,.93,1.) * (fold * .15 + move * .14) * gleam * (1. - valley);
  float prism = edge / ${RAIL.surface.feather};
  image += vec3(.52,.67,1.) * exp2(-prism * prism) * (.21 * fold + .25 * move);
#else
  float film = smoothstep(.61, 1.58, abs(vX));
  image = mix(image, ground, side * (.18 + .16 * film) + film * .18);
  float prism = edge / ${RAIL.surface.feather};
  float flash = exp2(-prism * prism);
  image += vec3(.32,.44,.7) * flash * vGlass * .23;
#endif
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image, 0., 1.), alpha));
  #include <colorspace_fragment>
}
`;
