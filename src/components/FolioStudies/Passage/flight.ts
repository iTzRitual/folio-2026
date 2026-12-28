import type { Edit } from "@/config/studyPassage";
import { silver } from "../Space/light";
import { cathode } from "./cathode";
import { optics } from "./shaders";

export const shardVertex = `
uniform vec2 uImpact;
uniform vec3 uLens;
uniform vec2 uSize;
uniform mat3 uTurn;
uniform vec2 uBounds;
uniform float uHold;
uniform float uOpening;
uniform float uFine;
#ifdef CRT_SHARDS
uniform vec4 uDisplay;
varying vec2 vProjection;
varying vec2 vPane;
#endif
attribute vec4 pivot;
attribute vec3 facet;
varying vec3 vNormal;
varying vec3 vPoint;
varying vec2 vScreen;
varying vec3 vFacet;
varying vec4 vMotion;

vec3 spin(vec3 p, vec3 axis, float angle) {
  float co = cos(angle);
  return p * co + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1. - co);
}

void main() {
  vec2 metric = uSize / uSize.y;
  vec3 point = uTurn * position / uBounds.x;
  vec3 center = uTurn * pivot.xyz / uBounds.x;
  center.y -= uBounds.y / uBounds.x;
  point.y -= uBounds.y / uBounds.x;
  float key = facet.z;
  vec3 dice = fract(vec3(key) * vec3(9.74, 34.18, 61.72));
  float mass = smoothstep(.074, .438, pivot.w);
  vec2 impact = uImpact * .68;
  float delay = length(center.xy - impact) + max(.0, .34 - center.z) * .32;
  float pull = smoothstep(0., .9, uHold);
  float load = smoothstep(.08 + .26 * delay, 1., uHold);
  float stress = smoothstep(.24 + .25 * delay, .95, uHold);
  float clock = uOpening;
  #ifdef CRT_SHARDS
    clock += .078 * sin(clock * 6.283185) * (1. - smoothstep(.31,.83,clock));
    clock -= .059 * smoothstep(.18,.62,uOpening) * (1. - smoothstep(.62,.95,uOpening));
  #endif
  float phase = max(.0, clock - (.006 + .092 * mass + .05 * delay) * (.17 + .83 * key));
  float beat = phase * (.84 + .30 * dice.y + .052 * uFine);
  float launch = 1. - exp2(-beat * (13. + 2. * uFine));
  float glide = beat * beat * (.51 + beat * .68);
  float run = launch * .43 + glide;
  float drift = (.038 + .095 * (1. - mass) * (.28 + dice.y)) * stress;
  vec2 radial = center.xy - impact * .56;
  float speed = (.3 + .8 * dice.z + .42 * (1. - mass)) * (.19 + 1.6 * length(radial));
  float force = (.65 + .44 * uFine) * speed * run;
  vec2 heading = normalize(radial + (dice.xy - .5) * (.13 + .36 * uFine));
  vec2 tangent = vec2(-heading.y, heading.x);
  float arc = (dice.x - .5) * (1.7 + .78 * uFine) + uFine * .42;
  vec3 axis = normalize(vec3(tangent.y + dice.z - .5, -tangent.x + dice.x - .5, 1.25 * dice.y - .67));
  float swing = (drift * 1.46 + run * (.58 + 1.67 * dice.x + 2.12 * uFine)) * sign(key - .5);
  #ifdef CRT_SHARDS
    swing += .77 * (dice.y - .49) * smoothstep(.33,.64,uOpening);
  #endif
  vec3 local = spin(point - center, axis, swing);
  vec3 normalView = spin(uTurn * normal, axis, swing);
  vec3 p = center + local;
  p.xy += (impact - p.xy) * (.054 * pull * (1. - launch));
  p.xy += (heading + tangent * arc * run) * (drift + force);
  p.y -= beat * beat * (.15 + .18 * key);
  p.x += uFine * (.33 * launch - .31 * glide) * (dice.y - .28);
  p.xy += (1. - uFine) * vec2(-.15,.084) * launch * smoothstep(.16,.33,center.z) * (.5 + dice.y);
  p.z += drift * (key - .32);
  float depth = smoothstep(-.42, .37, center.z + (dice.x - .48) * .46);
  float approach = mix(.33 + .23 * depth, .104 + .45 * depth, uFine);
  float travel = approach * launch + (.26 + depth * .22) * beat + 1.85 * phase * phase * phase;
  #ifdef CRT_SHARDS
    float reveal = smoothstep(.155,.47,uOpening);
    vec2 gap = vec2(.31 + .19 * mass, .28 + .11 * mass);
    p.xy += heading * gap * reveal * (1. - .41 * uFine);
  #endif
  float perspective = max(.102, 1. - travel - p.z * (.24 + .275 * beat) * launch);
  vec2 origin = mix(uLens.xy, vec2(.5,.52), smoothstep(.04,.68,uOpening));
  #ifdef CRT_SHARDS
    origin = mix(uLens.xy, uDisplay.xy, smoothstep(.035,.423,uOpening));
  #endif
  vec2 screen = origin + p.xy * uLens.z / (metric * perspective);
  float z = .35 - .62 * (travel + p.z * .57);
  gl_Position = vec4((screen * 2. - 1.) * perspective, z * perspective, perspective);
  #ifdef CRT_SHARDS
    vProjection = screen * perspective;
    vec3 pane = spin(normalize(center + vec3(.013,.029,.009)), axis, swing);
    vPane = pane.xy * vec2(.155,.12) + (dice.xy - .5) * .112;
  #endif
  if (facet.x > .5 && stress == 0. && launch == 0.) gl_Position = vec4(2.,2.,2.,1.);
  vScreen = screen;
  vPoint = point;
  vNormal = normalView;
  vFacet = facet;
  vMotion = vec4(load, launch, travel, mass);
}
`;

const lens = optics + `
uniform vec2 uImpact;

vec3 pageLight(vec2 uv, vec2 prism) {
  return vec3(texture2D(inputBuffer, uv + prism).r, texture2D(inputBuffer, uv).g, texture2D(inputBuffer, uv - prism).b);
}

vec2 cameraAt(vec2 uv, float t) {
  float track = 1. - smoothstep(.0,.83,t);
  vec2 from = mix(vec2(.5),uLens.xy,track);
  vec2 to = mix(vec2(.5),displayCenter(),track);
  return to + (uv - from) * (1. - .37 * track);
}
`;

export const shardFragment = (edit?: Edit) => silver + lens + `
#ifdef CRT_SHARDS
varying vec2 vProjection;
varying vec2 vPane;
${cathode(edit)}
#endif
varying vec3 vFacet;
varying vec4 vMotion;

void main() {
  float t = uOpening;
  vec2 metric = uSize / uSize.y;
  vec3 n = normalize(vNormal);
  float load = vMotion.x;
  float launch = vMotion.y;
  float travel = vMotion.z;
  float seed = vFacet.z;
  float wall = step(.5, vFacet.x) * (1. - step(1.5, vFacet.x));
  float inner = step(1.5, vFacet.x);
  float radius = length(vPoint.xy - uImpact) + max(0., .36 - vPoint.z) * .36;
  float pressure = smoothstep(.04,.32,uHold - radius * .55);
  float strike = band(radius - uHold * 1.17, .082) * smoothstep(.04,.21,uHold);
  float exposure = max(pressure, launch);
  float f = max(.0007, fwidth(vFacet.y) * .53);
  float bevel = band(vFacet.y, .0034 + f);
  float groove = band(vFacet.y,.012 + f);
  vec3 eye = normalize(vec3((.5 - vScreen) * metric, 1.29));
  vec3 r = reflect(-eye, n);
  vec3 ray = refract(-eye, n, .663);
  float fresnel = pow(1. - clamp(dot(eye, n), 0., 1.), 3.);
  vec2 tangent = normalize(n.xy + vec2(.0001));
  float stripLight = r.x + .26 * r.y + sin(seed * 26.) * .21 - .56 * load + .61 * launch;
  float line = band(stripLight, .038) + band(stripLight + .12, .016) * .65;
  vec3 unitColor = mix(vec3(.32,.54,.97), vec3(.90,.96,1.), seed);
  vec3 silverEdge = 1.6 * softboxes(r) + unitColor * (.35 + 1.45 * line);
  vec3 original = launch < .95 ? polishedGlass() : vec3(.0);
  float roomWeight = smoothstep(.13,.56,t);
  #ifdef CRT_SHARDS
    roomWeight = smoothstep(.008,.26,t);
  #endif
  vec2 offset = (ray.xy * .27 - n.xy * (.028 + .06 * wall) - tangent * groove * .043) / metric;
  vec2 direction = normalize(offset + vec2(.001));
  vec2 splitRay = direction * (.0016 + .006 * fresnel + .005 * bevel + .0027 * wall) / metric;
  vec2 page = vScreen + offset + .032 * r.xy / metric;
  vec3 type = roomWeight < 1. ? pageLight(page, splitRay) : vec3(0.);
  vec2 room = cameraAt(vScreen, t) + offset * (.74 + .15 * seed);
  #ifdef CRT_SHARDS
    float mirrorLight = smoothstep(.04,.26,t) * (1. - smoothstep(.56,.84,t));
    vec2 surface = vProjection * gl_FragCoord.w;
    vec2 trace = (surface - displayCenter()) * metric;
    vec2 returning = displayCenter() + (trace * (1.016 - .36 * travel) - vPane + r.xy * .012) / metric;
    float window = mirrorLight * (1. - wall) * (1. - .82 * groove);
    room = mix(room, returning, window * .977);
  #endif
  vec3 image = photograph(room, splitRay * .74);
  vec3 tv = photograph(displayCenter() + (.18 * r.xy + vPoint.xy * .18) / metric, splitRay * .42);
  vec3 glass = mix(type, image, .27 + .73 * roomWeight);
  float stripe = r.y + r.x * .56 + .09 * vPoint.y - .13;
  float led = band(stripe,.022) + .38 * band(stripe - .041,.012);
  float mirror = .31 * band(r.x - .34,.38);
  glass *= vec3(.81,.928,1.035) * (.77 + .17 * n.y + mirror);
  glass += (.07 + .14 * fresnel + .1 * wall) * tv * (.02 + .98 * band(r.x + .3, .39));
  glass += silverEdge * (.002 + .035 * fresnel + .012 * wall) + environment(r) * (.016 + .045 * fresnel);
  glass += softboxes(r) * (.061 + .14 * line) + .046 * softboxes(ray) * inner;
  glass += (.28 + .82 * mirror) * led * vec3(.84,.926,1.);
  vec3 halo = 1. - smoothstep(.007,.062,abs(r.y - r.x * .21 - .67 + vec3(.035,.0,-.035)));
  vec3 strip = 1. - smoothstep(.003,.026,abs(r.x * .22 + r.y + .41 - n.x * .6 + vec3(.036,.0,-.036)));
  glass += halo * (.17 + .53 * wall) + strip * (.16 + .53 * fresnel);
  glass += .046 * smoothstep(.77, .97, r.y) * vec3(.6,.81,1.);
  #ifdef CRT_SHARDS
    float filament = band(t-.43,.088) + .58 * band(t-.56,.077);
    float glint = r.y + r.x * .21 + (vScreen.y - uDisplay.y) * .59 + .12 - t * .61;
    float ribbon = band(glint,.028) + .21 * band(glint,.093);
    vec3 shineColor = mix(vec3(.24,.56,1.),vec3(.86,.95,1.),ribbon);
    glass += (.31 * image + .14 * tv) * mirrorLight;
    glass = mix(glass, image * vec3(1.63,1.81,1.96) + glass * .24, window * .82);
    glass += filament * shineColor * ((.34 + .57 * fresnel) * ribbon + bevel * .091);
  #endif
  float reveal = mix(.22 * load, .99, launch) + .17 * wall;
  reveal = mix(reveal,1.,smoothstep(.88,.95,launch));
  vec3 color = mix(original, glass, min(1.,reveal + inner * .11));
  float highlight = .27 + .52 * band(r.y - .61, .24) + .51 * line + .28 * seed;
  float shine = (.38 * pressure * (1. - .69 * launch) + 1.52 * strike + .14 * launch) * highlight;
  color *= 1. - .38 * groove * exposure;
  color += (.73 * bevel + .12 * groove + .14 * wall) * silverEdge * shine;
  color += unitColor * strike * (.028 + groove * .15);
  color += .064 * tv * load * (1. - launch);
  float nearEye = smoothstep(.8, 1.01, travel);
  float vanish = max(nearEye,smoothstep(.76,.963,t));
  #ifdef CRT_SHARDS
    if (vanish > 0.) color = mix(color, kinescope(vProjection * gl_FragCoord.w, t), vanish);
  #else
    if (vanish > 0.) color = mix(color, texture2D(uRoom,cameraUV(cameraAt(vScreen, t))).rgb, vanish);
  #endif
  float defocus = .018 + .95 * smoothstep(.59, .963, travel + vPoint.z * .14 * launch);
  gl_FragColor = vec4(color,defocus * (1. - vanish));
  #include <colorspace_fragment>
}
`;

export const backdrop = lens + `
vec3 litScreen(vec2 uv, vec2 separated, vec2 dir, float distance, float turn) {
  vec2 shift = turn * dir / (uSize / uSize.y);
  vec3 one = pageLight(uv, separated);
  vec3 two = pageLight(uv + shift, separated);
  vec3 echo = texture2D(inputBuffer, uv + shift * .54).rgb;
  return mix(one, (one + echo + two) / 3., clamp(distance,0.,1.));
}
vec3 mixScreen(vec3 color) {
  if (uOpacity < 1.) return mix(texture2D(inputBuffer,vUv).rgb,color,uOpacity);
  return color;
}
vec3 holdFrame(float strength, float lensRadius) {
  vec2 metric = uSize / uSize.y;
  vec2 p = (vUv - uLens.xy) * metric - uLens.z * uImpact * .68;
  float force = smoothstep(.0,1.,uHold) * strength * band(length(p),lensRadius);
  return texture2D(inputBuffer, vUv + force * p / metric).rgb;
}
`;

export const fractureLens = `
vec2 refractTitle(vec2 p, float t, float side, float tension, float wave, float pull, out float arc) {
  float radius = length(p);
  float flank = dot(p,vec2(.31,.95));
  float bend = wave * (.125 * sin(flank * 10.1 - t * 1.6) + .128 * side * p.y);
  vec2 axis = p * mat2(cos(bend),sin(bend),-sin(bend),cos(bend));
  arc = band(abs(flank) + .16 * radius - t * 1.57,.097);
  return axis * (1. + tension - .67 * pull - wave * (.16 * radius + .075 * arc));
}
`;

export const fractureScene = backdrop + fractureLens + `
vec3 reveal() {
  if (uOpening == 0.) return holdFrame(.054,.31);
  vec2 metric = uSize / uSize.y;
  float t = uOpening;
  float press = smoothstep(.0,1.,uHold);
  float snap = 1. - exp2(-9. * t);
  float pull = smoothstep(.025,.56,t);
  float wave = snap * (1. - pull);
  vec2 anchor = uLens.xy + uLens.z * uImpact * .68 / metric;
  vec2 p = (vUv - anchor) * metric;
  float radius = max(.001, length(p));
  vec2 heading = p / radius;
  float tension = press * .054 * band(radius,.31) * (1. - snap);
  float flank = dot(p,vec2(.31,.95));
  float arc;
  vec2 page = anchor + refractTitle(p,t,sign(p.x),tension,wave,pull,arc) / metric;
  vec2 light = heading * wave * (.017 * arc + .0051 + .0021 * radius);
  float shutter = .09 + .24 * min(radius,1.) + .037 * sin(flank * 5.2 + p.x);
  float cover = smoothstep(shutter - .09, shutter + .19, t);
  vec3 type = cover < 1. ? litScreen(page,light / metric,heading,wave * 2.,radius * wave * .036) : vec3(0.);
  vec2 offset = (.025 * arc + .012) * wave * heading / metric;
  vec3 photo = cover > 0. ? photograph(cameraAt(vUv,t) + offset, .25 * light / metric) : vec3(0.);
  vec3 shade = mix(type,photo,cover);
  shade += vec3(.19,.42,.76) * (.022 * arc + .007) * wave;
  return shade;
}
void main() {
  vec3 color = uOpening >= .65 ? texture2D(uRoom,cameraUV(cameraAt(vUv,uOpening))).rgb : reveal();
  gl_FragColor = vec4(mixScreen(color),0.);
  #include <colorspace_fragment>
}
`;

export const burstScene = backdrop + `
vec3 reveal() {
  if (uOpening == 0.) return holdFrame(.077,.21);
  vec2 metric = uSize / uSize.y;
  float t = uOpening;
  float press = smoothstep(.0,1.,uHold);
  float snap = 1. - exp2(-16. * t);
  float push = smoothstep(.015,.66,t);
  float wave = snap * (1. - push);
  vec2 anchor = uLens.xy + uLens.z * uImpact * .68 / metric;
  vec2 p = (vUv - anchor) * metric;
  float radius = max(.001, length(p));
  vec2 heading = p / radius;
  float side = sign(p.x - .28 * p.y);
  float line = p.y + p.x * .21;
  float sheet = sin(17. * line + .18) * .007 + cos(27. * line + .29) * .009;
  float cut = abs(p.x - .25 * p.y) + abs(line * .67);
  float tension = press * .077 * band(radius,.21) * (1. - snap);
  float fold = cut - (.054 + 1.16 * push);
  float grip = wave * band(fold,.23);
  float hinge = side * (.14 * wave + .22 * grip + .47 * push);
  vec2 drag = p * tension - vec2(hinge, -.18 * hinge + grip * (sheet + line * .61));
  vec2 fringe = vec2(side, line) * (.022 * grip + .006 * wave * radius) / metric;
  float cover = smoothstep(-.23,.12,-fold) * smoothstep(.03,.14,t);
  cover = mix(cover,1.,smoothstep(.36,.58,t));
  vec3 type = cover < 1. ? litScreen(vUv + drag / metric, fringe,vec2(side,-side*.22),wave*1.6,.068 * grip) : vec3(0.);
  vec3 photo = cover > 0. ? photograph(cameraAt(vUv,t) + .046 * grip * heading / metric, fringe * .3) : vec3(0.);
  vec3 shade = mix(type,photo,cover) + vec3(.064,.12,.19) * (.21 * grip * grip + .036 * wave);
  return shade;
}
void main() {
  vec3 color = uOpening >= .66 ? texture2D(uRoom,cameraUV(cameraAt(vUv,uOpening))).rgb : reveal();
  gl_FragColor = vec4(mixScreen(color),0.);
  #include <colorspace_fragment>
}
`;
