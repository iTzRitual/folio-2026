import { RAIL } from "@/config/studyRail";
import { SWEEP_GLSL } from "@/lib/themeSweep";

const A = RAIL.arc;
export const common = `
uniform vec4 uPlate;
uniform vec3 uLane;
uniform vec2 uAim;
uniform float uOffset;
uniform float uSpeed;
varying vec2 vUV;
varying vec2 vScreen;
varying float vHeight;
varying vec4 vArc;
`;

export const arcVertex = common + `
void main(){
  vec2 p = position.xy * uPlate.zw + uPlate.xy;
  float t = uOffset + p.x / uLane.x;
  float a = abs(t);
  float d = max(0., a - ${A.flat});
  float k = 1. - exp(-4. * d);
  float x = sign(t) * (min(a, ${A.flat}) + d / (1. + ${A.curve} * d));
  float travel = abs(uSpeed);
  float facing = exp(-1.32 * t*t);
  float wing = exp(-6. * pow(abs(x - uAim.x), 2.)) * k;
  float shift = uSpeed * .22;
  float pulse = sin(4.44 * (x + shift)) * uSpeed;
  float roll = cos(4.44 * (x + shift)) * travel;
  float depth = uLane.y * d * k * (1. + .43 * travel);
  float projection = (1. + ${A.relief} * wing) / (1. + depth);
  projection *= 1. + .145 * pulse - ${A.retreat} * travel - .043 * travel * (1. - facing);
  float chord = cos(3.141593 * p.y);
  x -= ${A.drift} * uAim.x * k;
  x += uLane.z * uSpeed * (chord - .48 + p.y * .38) * (.54 + .46 * facing);
  x -= x * travel * .072;
  float y = p.y * projection;
  y += ${A.pulse} * roll + .016 * (travel - pulse);
  y += uAim.y * (.020 * wing + .016 * x * facing);
  y -= .018 * d;
  vec4 world = modelMatrix * vec4(x * uLane.x, y, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz / max(.36,projection), 1.);
  vHeight = world.y;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vUV = uv;
  vArc = vec4(t, p.y, k, wing);
}
`;

export const arcFragment = SWEEP_GLSL + common + `
uniform sampler2D uPoster;
uniform sampler2D uLoop;
uniform float uPlay;
uniform vec4 uCrop;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlBottomY;
uniform float uCurlFadeEndDrop;
uniform float uCurlDim;

float lobe(float distance, float width){
  float v = distance / width;
  return exp2(-v*v);
}

void main(){
  vec2 p = vUV - .5;
  float corner = min(${RAIL.surface.rounding}, min(uPlate.z,uPlate.w) * .084);
  vec2 q = (abs(p)-.5) * uPlate.zw + corner;
  float edge = corner - length(max(q, vec2(0.))) - min(0.,max(q.x, q.y));
#ifdef TIDE
  edge = .5 - abs(vArc.y);
#endif
  float aa = max(fwidth(edge), .0004);
  float rise = (vHeight-uCurlFoldY) / uCurlFadeEndRise;
  float fall = (uCurlBottomY-vHeight) / uCurlFadeEndDrop;
  float alpha = smoothstep(0., aa, edge) * (1.-smoothstep(-.075,.71,max(rise, fall))) * (1.-uCurlDim);
  alpha *= 1. - smoothstep(${A.arcWidth},2.07,abs(uOffset));
  if (alpha < .001) discard;
  float x = vArc.x;
  float y = vArc.y;
  float k = vArc.z;
  float glow = vArc.w;
  float speed = abs(uSpeed);
  float rim = lobe(edge,.014);
  float side = sign(x);
  float bend = k * k;
  float drift = (1. - 4. * p.x * p.x);
  float diagonal = y * (.08 + .062 * side - .05 * uAim.y);
  float stripe = abs(x) - .59 - diagonal + side * (.154 * uAim.x + uSpeed * ${A.roll});
  float glass = lobe(stripe,.069) + .28*lobe(stripe-.079,.004);
  vec2 st = p * (1. - .024*bend);
  st.x += (.025*clamp(uOffset,-1.,1.) + uSpeed*.044 + uAim.x*.003) * drift;
  st -= rim * sign(p) * vec2(.003,.004);
  vec2 f = uCrop.xy + st * uCrop.zw;
  vec2 ab = (vec2(.0022 * side * bend + .0043 * uSpeed, .0006 * bend) + rim * sign(p) * .0016) * uCrop.zw;
  vec3 image = texture2D(uPoster, f).rgb;
  if (bend + rim + speed > .025) {
    image.r = texture2D(uPoster, f + ab).r;
    image.b = texture2D(uPoster, f - ab).b;
  }
  if (uPlay > .001) image = mix(image, texture2D(uLoop,f).rgb, uPlay);
#ifdef TIDE
  float flare = smoothstep(.44, .96, abs(x));
  float streak = flare * (.48 + speed * .52);
  if (streak > .006) {
    vec2 spread = vec2(side, y * 1.5) * uCrop.zw;
    vec2 delta = spread * streak * ${RAIL.tide.blur};
    vec2 prism = spread * streak * ${RAIL.tide.fringe};
    float bias = streak * 3.65;
    vec3 outwards = texture2D(uPoster, f + delta, bias).rgb;
    vec3 inwards = texture2D(uPoster, f - delta, bias).rgb;
    vec3 blurred = texture2D(uPoster,f,bias).rgb;
    blurred.r = texture2D(uPoster,f+prism,bias).r;
    blurred.b = texture2D(uPoster,f-prism,bias).b;
    image = mix(image, blurred*.62+.19*(inwards+outwards),smoothstep(.0,.48,streak));
  }
#endif
  image = sRGBTransferOETF(vec4(image, 1.)).rgb;
  vec3 bg = sRGBTransferOETF(vec4(themeSweptColor(vScreen), 1.)).rgb;
  float light = smoothstep(.34,.75,bg.r);
  float shade = smoothstep(.5,1.53,abs(x));
  float tone = max(0., bend * ${A.sideDim} - glow*.196);
  image = mix(image * (1. - tone * (1. - .6*light)), bg, shade * (.46 + .25*light));
  vec3 tint = mix(vec3(.58,.78,1.),vec3(1.,.79,.62),smoothstep(-.3,.32,y*side-uAim.y*.2));
  float fresnel = (.054 + ${A.shine} * glass) * bend + speed * glass * .105;
  vec3 dispersion = vec3(lobe(stripe+.074,.013),lobe(stripe+.066,.012),lobe(stripe+.057,.012));
  float line = lobe(edge-.0026, .0014 + aa*.28);
  image += (tint*fresnel + dispersion * .127 * (k + .42*speed)) * (1. - .42*light);
  image += tint * line * (.052 + .32 * lobe(stripe, .136) + .16*bend);
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image, 0., 1.), alpha));
  #include <colorspace_fragment>
}
`;
