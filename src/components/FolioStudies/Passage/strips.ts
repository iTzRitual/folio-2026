import { BoxGeometry, InstancedMesh, ShaderMaterial } from "three";
import { PASSAGE } from "@/config/studyPassage";
import { ejectCamera } from "./montage";
import type { Passage } from "./passage";

const { count, segments, launch, end } = PASSAGE.rasterStrips;

const surfaces = `
varying vec2 vFace;
varying vec2 vSource;
varying vec3 vNormal;
varying vec3 vFlight;
`;

const vertexShader = surfaces + ejectCamera + `
uniform vec4 uDisplay;
uniform vec2 uSize;
uniform float uRoomAspect;
uniform float uOpening;

void main() {
  float id = float(gl_InstanceID);
  vec4 die = fract((id+1.) * vec4(.75487767,.56984029,.438579,.819873));
  float group = floor(id / 4.);
  float key = mod(id,4.);
  float side = mod(group,2.) < 1. ? -1. : 1.;
  float delay = group * .092 + .136 * die.z;
  float age = (uOpening - ${launch}) / (${end} - ${launch});
  float f = clamp((age-delay) / (.494 + .112 * die.x),0.,1.);
  if (f <= 0. || f >= 1.) {
    gl_Position = vec4(3.,3.,3.,1.);
    return;
  }
  vec2 metric = uSize / uSize.y;
  float ratio = metric.x / uRoomAspect;
  vec2 fit = vec2(min(1.,ratio), min(1.,1./ratio));
  vec2 centre = .5 + (uDisplay.xy - .5) / fit;
  vec2 size = uDisplay.zw * metric / (fit * framing(uOpening,uDisplay.zw));
  vec2 part = vec2(side * (.122 + die.w * .196), (key-1.5)*.184);
  float large = step(.67,die.x);
  float lead = 1. - step(.01, id);
  float heading = -.9 + .48 * key + .17 * group + (die.y-.5) * .52;
  heading += sin(f * 2.64) * (.53 * die.z - .23);
  vec2 axis = vec2(side * cos(heading), sin(heading));
  vec2 transverse = vec2(-axis.y,axis.x);
  float tip = .027 + .74 * f * (die.x-.33) + heading * .66;
  vec2 face = vec2(side * cos(tip),sin(tip));
  vec2 upright = vec2(-sin(tip),side*cos(tip));
  float spin = .082 + f * (1.83 + 3.68 * die.y) * sign(die.w - .48);
  float start = smoothstep(0.,.21,f);
  float strength = .42 + .65 * die.y + .47 * large + .85 * lead;
  float lengthX = (.062 + .052 * die.x + .107 * f) * strength * start;
  float heightY = (.018 + .044 * die.z + .03 * large) * strength * start;
  float s = position.x;
  float fold = spin + s * (die.x - .38) * 1.24;
  float c = cos(fold);
  float sn = sin(fold);
  float width = heightY * (1. - abs(s + (die.z - .5) * .62) * 1.1);
  float v = width * position.y;
  float z = position.z * width * .114;
  vec2 point = part * size;
  point += axis * (.033 + .35 * f + .47 * f * f) * (.38 + die.w * .55);
  point += transverse * sin(3.141593 * f) * (.22 * die.x-.1);
  point.y -= f * f * (.12 + die.w * .09);
  float streak = s * lengthX + v * (die.x-.61) * 1.85;
  float arc = (s*s - .08) * (die.w - .46) * lengthX * .71;
  point += face * streak + upright * (v * c - z * sn + arc);
  float distance = max(.076,1. - .97 * f - v * sn - z * c - streak * .49);
  gl_Position = vec4((centre * 2. - 1.) * distance + 2. * point / metric, (.128-.96*f) * distance, distance);
  vFace = position.xy;
  vSource = uDisplay.xy + (part * .68 + vec2(s * .58,position.y * .32)) * uDisplay.zw;
  vFlight = vec3(f,die.y,die.w);
  vNormal = vec3(face * normal.x + upright * (c*normal.y - sn*normal.z), sn*normal.y + c*normal.z);
}
`;

const fragmentShader = surfaces + `
uniform sampler2D uRoom;

void main() {
  vec3 n = normalize(vNormal);
  float f = vFlight.x;
  vec2 p = abs(vFace);
  float edge = 1. - smoothstep(.0,.053,.5-max(p.y,p.x));
  float fresnel = 1. - abs(n.z);
  vec2 bend = n.xy * (.061 + .042 * vFlight.y) + vec2(.021*vFace.y,.019*vFace.x*vFace.x);
  vec2 split = n.xy * (.0022 + .0041 * fresnel);
  vec3 image = texture2D(uRoom,vSource + bend).rgb;
  image.r = texture2D(uRoom,vSource + bend + split).r;
  image.b = texture2D(uRoom,vSource + bend - split).b;
  float rows = .68 + .32 * cos(vFace.y * 89.);
  vec3 tint = mix(vec3(.24,.56,1.),vec3(1.,.61,.26),smoothstep(.59,.87,vFlight.y));
  float flash = pow(max(0.,1.-abs(n.y-.33)),12.);
  vec3 color = image * (.43 + .7 * rows + .19 * n.y);
  float scratch = 1. - smoothstep(.0,.053,abs(dot(n,vec3(.143,.51,.17)) + vFace.x * .21 + vFace.y * .26));
  color += tint * (.03 + edge * (.43 + fresnel*.65) + .38 * flash + .14 * scratch);
  color += vec3(.37,.63,1.) * smoothstep(.29,.49,vFace.x) * (.07 + .24 * rows);
  color *= .46 + .51 * vFlight.z;
  gl_FragColor = vec4(color, .098 + .9 * smoothstep(.42,.91,f));
  #include <colorspace_fragment>
}
`;

export function strips(uniforms: Passage["optics"]) {
  const shape = new BoxGeometry(1,1,1,segments);
  const surface = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, toneMapped: false });
  const stream = new InstancedMesh(shape, surface, count);
  stream.frustumCulled = false;
  return stream;
}
