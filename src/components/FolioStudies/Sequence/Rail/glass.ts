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
`;

export const railVertex = common + `
void main(){
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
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
  float film = smoothstep(.61, 1.58, abs(vX));
  image = mix(image, ground, side * (.18 + .16 * film) + film * .18);
  float prism = edge / ${RAIL.surface.feather};
  float flash = exp2(-prism * prism);
  image += vec3(.32,.44,.7) * flash * vGlass * .23;
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image, 0., 1.), alpha));
  #include <colorspace_fragment>
}
`;
