import { SEQUENCE } from "@/config/studySequence";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { filmSample } from "../Optic/photography";

const P = SEQUENCE.panorama;
const common = `
uniform vec2 uAim;
uniform float uOffset;
uniform float uSpeed;
uniform float uEnter;
varying vec2 vST;
varying vec2 vScreen;
varying float vHeight;
varying float vBend;
varying float vArc;
`;

export const screenVertex = common + `
void main(){
  float x = position.x + uOffset * ${(1 + P.space).toFixed(4)};
  float edge = min(3., abs(x));
  float bend = max(0.,edge - .265);
  float curve = 1. - exp(-bend * 3.95);
  float sweep = uSpeed * sin(3.141593 * uv.y);
  float distance = .265 + bend / (1. + bend * .58);
  float z = curve * bend * (1.04 + .36 * uEnter);
  float sagittal = x * exp(-x*x*2.7);
  float depth = ${P.depth} * z + uEnter * .12;
  float y = position.y / (1. + z * .68);
  y += (.036 * uAim.y + .048 * uSpeed) * sagittal;
  y -= ${P.depth} * .09 * z;
  y += .042 * bend * uAim.y;
  y -= uEnter * (.29 + .23 * cos(4.5 * x + 1.1));
  float forward = .088 * sweep * exp(-.9 * x * x) + .038 * uAim.x * curve;
  float x1 = sign(x) * min(edge, distance) + forward;
  vec2 p = vec2(x1 * ${P.aspect}, y);
  vec4 world = modelMatrix * vec4(p, 0., 1.);
  vec4 eye = viewMatrix * world;
  gl_Position = projectionMatrix * vec4(eye.xyz * (1. + depth), 1.);
  vHeight = world.y;
  vScreen = .5 + .5 * gl_Position.xy / gl_Position.w;
  vST = uv;
  vArc = x;
  vBend = curve;
}
`;

export const screenFragment = SWEEP_GLSL + common + `
uniform sampler2D uSource;
uniform sampler2D uPoster;
uniform float uLive;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlDim;
const float uChange = 0.;
${filmSample}

float gaussian(float v, float width){
  float n = v/width;
  return exp2(-n*n);
}

void main(){
  vec2 ratio = vec2(${P.aspect}, 1.);
  vec2 p = vST - .5;
  float r = ${P.radius};
  vec2 q = (abs(p) - .5) * ratio + r;
  float edge = r - length(max(q, vec2(0.))) - min(0.,max(q.x, q.y));
  float aa = max(fwidth(edge), .0004);
  float rise = (vHeight-uCurlFoldY) / uCurlFadeEndRise;
  float alpha = smoothstep(0., aa, edge) * (1.-smoothstep(-.04,.74,rise)) * (1.-uCurlDim);
  alpha *= 1. - smoothstep(.57,1.,uEnter);
  alpha *= 1. - smoothstep(1.46, 1.94, abs(uOffset));
  if(alpha<.001) discard;
  float axis = sign(vArc);
  float rim = gaussian(edge,.019);
  float glass = vBend * vBend;
  vec2 pos = vST;
  pos.x += (.031 * uSpeed + .092 * p.x) * (1. - 4. * p.x * p.x);
  pos.x -= axis * glass * .010;
  pos.y += p.y * (glass * .035 + abs(uSpeed) * .047);
  pos.x += .006 * uAim.x * (1. - 4. * p.x * p.x);
  pos -= sign(p) * rim * vec2(.003,.004);
  vec2 ab = vec2(.0025 * axis * glass + .0031 * uSpeed, .0007 * glass) + rim * sign(p) * vec2(.0016,.0023);
  vec2 px = max(fwidth(pos),vec2(.0001));
  vec3 image = frame(uSource,uPoster,uLive,clamp(pos,.002,.998),ab,px);
  vec3 bg = themeSweptColor(vScreen);
  float day = smoothstep(.08,.72,bg.r);
  float offset = abs(vArc) - .57 - p.y * (.12 * axis + .06 * uSpeed) + axis * (.12 * uAim.x + .15 * uSpeed);
  float window = gaussian(offset,.068);
  float strip = gaussian(offset+.073,.008);
  float fresnel = glass * (.065 + .24*window) + strip * vBend * .09;
  vec3 tint = mix(vec3(.58,.75,1.),vec3(1.,.79,.6),smoothstep(-.20,.34,p.y*axis-uAim.y*.25));
  float lift = gaussian(edge-.003,.0018+.32*aa);
  float glint = gaussian(offset+.092,.094);
  vec3 split = vec3(gaussian(offset-.044,.014),gaussian(offset-.051,.013),gaussian(offset-.057,.012));
  image *= 1.-glass * (.47-.15*day);
  image = mix(image, sRGBTransferOETF(vec4(bg,1.)).rgb, smoothstep(.60,1.52,abs(vArc))*(.60+.21*day));
  image += (tint*fresnel + split*.115*vBend) * (1.-.33*day);
  image += lift * tint * (.05 + .41 * glint + .12 * glass);
  gl_FragColor = sRGBTransferEOTF(vec4(clamp(image,0.,1.),alpha));
  #include <colorspace_fragment>
}
`;
