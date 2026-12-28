import { LIGHT_FIELD } from "@/config/studyLightField";
import { transmission } from "../LightField/light";

const glass = `
uniform sampler2D uRoom;
uniform float uRoomAspect;
uniform float uReady;

vec2 cameraUV(vec2 uv) {
  float ratio = (uSize.x / uSize.y) / uRoomAspect;
  return (uv - .5) * vec2(min(1.,ratio), min(1.,1./ratio)) + .5;
}

vec3 photograph(vec2 uv, vec2 dispersion) {
  vec2 p = cameraUV(uv);
  vec3 scan = vec3(texture2D(uRoom,p+dispersion).r,texture2D(uRoom,p).g,texture2D(uRoom,p-dispersion).b);
  return scan;
}
`;

export const revealFragment = transmission + glass + `
uniform float uAim;
uniform float uPress;
uniform float uWake;
uniform float uHalo;

void main() {
  vec4 touch = trail(mix(vec2(1.), vec2(${LIGHT_FIELD.wake.gain}, ${LIGHT_FIELD.wake.radius}), uWake));
  if (uHalo <= .001 && touch.w <= .001) discard;
  vec3 bg = themeSweptColor(vUv);
  float paper = smoothstep(.08,.72,bg.r);
  vec2 metric = uSize / uSize.y;
  vec2 q = (vUv - uLens.xy) * metric;
  float grain = dust(gl_FragCoord.xy);
  float radius = length(q) / uLens.z;
  float focus = exp2(-radius * radius * 2.45) * uAim * uHalo;
  float strength = smoothstep(.01,mix(.91,.57,uWake),touch.w);
  vec3 color = bg;
  if (uHalo > .001) {
    vec2 surface = vUv * uSize;
    float rib = smoothstep(.81, 1., cos(.99 * (surface.x + .05 * surface.y)));
    vec3 stock = halo(q, bg, paper) + mix(.00095, -.008,paper) * (rib - .14);
    color = mix(bg, stock, uHalo);
  }
  if (uReady > .5 && (touch.w > .001 || focus > .002 || uPress > 0.)) {
    vec2 n = touch.yz;
    float wind = uTime * 1.7;
    vec2 ring = q / uLens.z;
    float axis = sin(n.x * 5.2 + n.y * 1.8 + sin(n.y * 5. + wind) * .59);
    float crease = sin(dot(vUv * metric, vec2(49., 61.)) + wind + axis * 2.7);
    float edge = mix(touch.x,length(n),uWake * .55) + .09 * axis + .03 * sin(n.y * 14. + n.x * 3. + wind);
    float facet = max(abs(n.x * .82 + n.y * .57), abs(n.x * -.49 + n.y * .87));
    float face = max(.81 * length(n),facet) + .038 * axis + .016 * crease;
    edge = mix(edge, .3 * edge + .7 * face, uWake);
    float signal = smoothstep(.0,mix(.5,.25,uWake),touch.w) * (1. - smoothstep(.48,1.14,edge));
    float glow = smoothstep(.013, .72, focus) * .51;
    float hold = uPress * (1. - smoothstep(.43, .5 + uPress * .61, radius)) * .96;
    float etched = uWake * paper;
    float cut = signal + .031 * crease;
    signal = mix(signal, smoothstep(.31,.52,cut),etched);
    float access = max(glow + hold,signal);
    float glaze = lobe(edge - .62,.102) * strength;
    float line = lobe(radius - .57 - uPress * .32,.087) * uPress;
    vec2 refraction = .089 * n + .032 * vec2(axis,sin(n.x * 5. - wind));
    vec2 warp = strength * refraction + .041 * ring * (focus + hold);
    float water = uWake * strength;
    float front = lobe(edge - .69,.17);
    warp = mix(warp, .025 * n + (.04 * n + .009 * vec2(axis, crease)) * front, water);
    vec2 room = mix(vUv, vec2(.5,.52), .13 * strength + .34 * water + .26 * hold);
    vec3 photo = photograph(room + warp / metric, (.25 + glaze) * .31 * warp / metric);
    vec3 mist = mix(vec3(.095,.17,.42),vec3(.692,.82,.98),paper);
    vec3 foil = split(edge - .59,.093,.092);
    vec3 arc = split(radius - .57 - uPress * .32,.079,.023);
    vec3 light = photo * (1.13 + .31 * strength) + mist * (.033 + .035 * axis);
    if (water > .0) {
      float title = 1. - smoothstep(.064,.131,abs(q.y));
      float ridge = smoothstep(-.44, .75, .83 * axis + .41 * crease - 1.24 * n.y);
      float iris = edge - .615 + .013 * axis;
      vec3 rim = split(iris, .023, .017);
      vec3 echo = split(iris - .106 + .065 * crease, .008, -.011);
      vec3 tint = mix(vec3(.39,.66,1.),vec3(1.,.82,.57), smoothstep(-.51,.41,n.x + n.y * .2));
      float flash = .54 * front + lobe(iris + .063,.055) + .52 * lobe(iris - .16,.054);
      vec3 glint = (.91 * rim + .62 * echo) * (.07 + .93 * ridge * ridge);
      light += water * (photo * .81 + glint + .18 * flash * tint * ridge);
      vec3 silver = mix(vec3(.48,.75,1.),vec3(1.,.83,.56),ridge);
      vec3 mirror = light * vec3(1.37,1.21,1.11) + silver * (.093 + .23 * front);
      float rimLight = lobe(cut - .53,.08) + lobe(iris + .065,.024);
      light = mix(light, mirror + silver * .68 * rimLight, paper);
      light = mix(light, mix(light * .22,bg,.73), title * water * paper);
      light = mix(light, light / (vec3(1.) + light * 5.), title * water * (1. - paper));
    }
    if (uHalo < 1.) {
      float peak = max(max(light.r, light.g), light.b);
      vec3 ink = light / (1. + 4. * max(0., peak));
      light = mix(mix(ink, mix(bg, light, .54), paper), light, uHalo);
    }
    color = mix(color,light,clamp(access * (.93 + .136 * grain),0.,1.));
    color += etched * smoothstep(.001,.036,touch.w) * (vec3(.18,.19,.22) * lobe(cut - .295,.101) - vec3(.092,.081,.069) * lobe(cut - .164,.035));
    color += mix(.26,.64,paper) * (foil * glaze * (1. - .94 * uWake) + arc * line) * (.8 + grain * .45);
  }
  float reveal = max(uHalo, smoothstep(.001, .048, touch.w));
  gl_FragColor = vec4(mix(bg,paperFinish(color,.87 * reveal,paper),uOpenness),1.);
  #include <colorspace_fragment>
}
`;

export const openingVertex = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const optics = `
varying vec2 vUv;
uniform highp sampler2D inputBuffer;
uniform vec4 uDisplay;
uniform vec3 uLens;
uniform vec2 uSize;
uniform float uHold;
uniform float uOpening;
uniform float uOpacity;
` + glass + `
float band(float x, float w) {
  float q = x / w;
  return exp2(-q*q);
}

vec2 displayCenter() {
  vec2 scale = cameraUV(vec2(1.)) - cameraUV(vec2(0.));
  return .5 + (uDisplay.xy - .5) / scale;
}
`;

export const openingFragment = optics + `
void main() {
  float t = uOpening;
  vec2 metric = uSize / uSize.y;
  vec2 center = mix(uLens.xy, vec2(.5), smoothstep(.12,1.,t));
  vec2 q = (vUv - center) * metric;
  float rise = smoothstep(.0,.78,t);
  float height = smoothstep(.16,1.,t);
  float start = uLens.z * .57;
  vec2 size = vec2(start * .79, start)
    + vec2(metric.x * .684 * rise, .717 * height);
  vec2 v = abs(q / size);
  float p = 2.08 + 2.36 * smoothstep(.1,.77,t);
  float contour = pow(pow(v.x,p) + pow(v.y,p),1./p);
  float arc = (1. - t) * sin(v.x * 2.3 - v.y * 4.2 + 5. * t);
  float d = contour - 1. + arc * .031;
  float lens = 1. - smoothstep(.48,1.,t);
  float alpha = (1. - smoothstep(-.143,.085,d)) * smoothstep(.0,.16,t) * uOpacity;
  float relief = band(d + .14,.14);
  float face = band(d + .054,.064);
  vec2 screen = mix(vUv, vec2(.5,.5) + q / metric, lens);
  vec2 displacement = (vUv - center) * (.22 * lens + dot(q,q) * .4) * lens;
  vec2 uv = mix(screen,vec2(.5),.44 * lens) + displacement * (.49 + .49 * relief);
  vec2 prism = q / metric * lens * (.043 + face * .126);
  vec3 photo = photograph(uv,prism);
  float rib = .5 + .5 * cos(vUv.y * uSize.y * 2.64);
  vec3 fire = vec3(band(d + .123,.068),band(d + .092,.068),band(d + .062,.068));
  vec3 shade = photo * (1. + lens * (.26 - .17 * rib));
  shade += (fire * .53 + relief * vec3(.16,.26,.56) + .014) * lens;
  gl_FragColor = vec4(mix(texture2D(inputBuffer, vUv).rgb, shade, alpha),1.);
  #include <colorspace_fragment>
}
`;
