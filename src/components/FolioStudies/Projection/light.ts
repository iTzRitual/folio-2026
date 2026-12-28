import { CONFIG } from "@/config/constants";
import { SWEEP_GLSL } from "@/lib/themeSweep";
import { radiance } from "../environment";
import { filmSample } from "../Optic/photography";

const varyings = `
varying vec3 vPoint;
varying vec2 vScreen;
varying float vHeight;
`;

const place = `
void place(vec4 point, float depth) {
  vHeight = point.y;
  vec4 c = projectionMatrix * point;
  point.z += depth;
  gl_Position = projectionMatrix * point;
  gl_Position.xy = c.xy * gl_Position.w / c.w;
  vScreen = .5 + c.xy * .5 / c.w;
}
`;

export const glassVertex = varyings + place + `
uniform vec2 uBounds;
#ifdef FOREGROUND
uniform vec2 uLens;
#endif
varying vec3 vNormal;

void main() {
  vec3 local = mat3(modelViewMatrix) * position;
  vPoint = local / length(modelViewMatrix[0].xyz);
  vPoint.y -= uBounds.y;
  vPoint /= uBounds.x;
  vec4 center = modelViewMatrix[3];
  vNormal = normalMatrix * normal;
#ifdef FOREGROUND
  float z = uLens.x + vPoint.z * uLens.y;
  float axis = uBounds.y * length(modelViewMatrix[0].xyz);
  center.y += axis;
  center.xy += (local.xy - vec2(0., axis)) / (1. - z);
  place(center, -center.z * z);
#else
  center.xy += local.xy;
  place(center, vPoint.z * .021);
#endif
}
`;

export const plateVertex = varyings + place + `
void main() {
  vPoint = position;
  place(modelViewMatrix * vec4(position, 1.), -.028);
}
`;

export const projectionFilm = SWEEP_GLSL + varyings + `
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform sampler2D uPrintA;
uniform sampler2D uPrintB;
uniform sampler2D uBounce;
uniform vec2 uVideos;
uniform float uChange;
uniform float uDirection;
uniform vec2 uAim;
uniform float uBehind;
uniform float uOpen;
uniform float uPresence;
uniform float uTime;
uniform vec3 uFilm;
uniform float uCurlFoldY;
uniform float uCurlFadeEndRise;
uniform float uCurlDim;

const float aspect = ${CONFIG.projectPreview.ASPECT};
const vec2 span = vec2(aspect, 1.);

float opacity() {
  float shade = smoothstep(0., uCurlFadeEndRise * .85, vHeight - uCurlFoldY);
  return uPresence * (1. - shade) * (1. - uCurlDim);
}

float lobe(float x, float r) {
  float v = x / r;
  return exp2(-v * v);
}

float pane(vec2 p) {
  vec2 size = .5 * span * vec2(.31 + .69 * uOpen, .074 + .926 * uOpen);
  float corner = mix(.027, .067, uOpen);
  vec2 v = abs(p) - size + corner;
  return min(max(v.x, v.y), 0.) + length(max(v, 0.)) - corner;
}

vec2 filmPoint() {
  return (vPoint.xy - uFilm.xy) * aspect / uFilm.z - uAim * vec2(.032, .019);
}

vec3 splitLight(float d, float width, float split) {
  vec3 q = (vec3(d) + vec3(-split, 0., split)) / width;
  return exp2(-q * q);
}

${filmSample}

vec3 emulsion(vec2 p, vec2 disp, out float band) {
  vec2 st = p / span + .5;
  vec2 stepPx = max(fwidth(st), vec2(.0003));
  vec2 channel = disp / span;
  band = 0.;
  if (uChange == 0.) return frame(uFrom, uPrintA, uVideos.x, st, channel, stepPx);
  float phase = mix(uChange, smoothstep(0., 1., uChange), .46);
  float d = p.y * uDirection + .21 * p.x * p.x - .18 * p.x - mix(-.72, .96, phase);
  band = lobe(d, .074);
  float skip = 1. - smoothstep(-.075, .075, d);
  vec2 normal = vec2(.42 * p.x - .18, uDirection);
  vec2 refract = normal * (band * .049 + .038 * lobe(d, .22));
  channel += normal * band * .022;
  vec3 a = vec3(0.);
  vec3 b = vec3(0.);
  if (skip < 1.) a = frame(uFrom, uPrintA, uVideos.x, st - refract - .05 * normal * phase, channel, stepPx);
  if (skip > 0.) b = frame(uTo, uPrintB, uVideos.y, st + refract + .05 * normal * (1. - phase), channel, stepPx);
  return mix(a, b, skip);
}

vec3 picture(vec2 uv, vec2 scatter) {
  float band;
  vec3 film = emulsion(uv, scatter, band);
  return sRGBTransferEOTF(vec4(film, 1.)).rgb + vec3(.32,.43,.58) * band;
}

vec3 bounce(vec2 p) {
  vec3 light = textureLod(uBounce, clamp(p * .41 + .5, .04, .96), 6.).rgb;
  return light * .23 / (.16 + max(max(light.r, light.g), light.b));
}
`;

export const plateFragment = projectionFilm + `
void main() {
  float alpha = opacity();
  if (alpha < .001) discard;
  vec2 q = filmPoint();
  float d = pane(q);
  vec3 bg = themeSweptColor(vScreen);
  float white = smoothstep(.08, .73, bg.r);
  vec2 p = vPoint.xy;
  float aura = lobe(length((p - vec2(.015, .118)) * vec2(.87, 1.06)), .366);
  float glow = lobe(d, .062);
  float outer = lobe(d, .15);
  float pool = lobe((p.y + .476) * 1.7, .109) * lobe(p.x, .27);
  vec3 tint = mix(vec3(.39,.64,1.), vec3(.18,.37,.62), white);
  vec3 warm = vec3(1.,.51,.19);
  vec3 rim = mix(tint, warm, smoothstep(-.4,.83,q.x + q.y * .76));
  float support = 1. - smoothstep(.485, .705, length(p * vec2(.875, 1.)));
  float visibility = support * max(aura, pool);
  vec3 color = mix(bg + .022 * tint, bg * .84, white);
#ifdef PRISMATIC_EMISSION
  vec3 prism = mix(vec3(.018,.28,1.), vec3(1.,.27,.048), smoothstep(-.43,.57,q.x - .21 * q.y));
  float shaft = lobe(d, .197) * smoothstep(.28,.64,abs(q.x));
  float mist = lobe(q.y * .87, .49) * lobe(abs(q.x) - .73, .37);
  color.rgb += (.085 * shaft + .051 * mist) * prism * (1. - white) * uOpen;
  visibility = max(visibility, support * max(.98 * shaft, .73 * mist));
#endif
  if (uBehind > 0.) {
    vec2 shift = q * lobe(d, .013) * .007;
    float reach = (1. - smoothstep(.028,.216,d)) * smoothstep(.0,.28,uBehind);
    color = mix(color, bg, reach);
    visibility = max(visibility, reach);
    if (d < .005) {
      vec3 film = picture(q - shift, -shift);
      float mask = 1. - smoothstep(-.002, .004, d);
      color = mix(color, film, mask * uOpen);
    }
    vec3 edge = splitLight(d, .0036, .0037);
    color += uOpen * smoothstep(.0,.37,uBehind) * ((1. - white * .85) * (.023 * glow + .013 * outer) * rim + .11 * edge * rim);
  }
  gl_FragColor = vec4(color, alpha * visibility);
  #include <colorspace_fragment>
}
`;

export const projectionStudio = `
varying vec3 vNormal;
uniform sampler2D uEnvironment;

${radiance}

vec3 studio(vec3 r) {
  float arc = r.y - r.x * .27;
  float ceiling = lobe(arc - .73, .146) * smoothstep(-.7,.32,r.z);
  float horizon = lobe(arc - .87, .021) * smoothstep(-.47,.1,r.z);
  float bar = lobe(r.x + .21 * r.y - .51, .086) * smoothstep(-.3,.2,-r.z);
  float sill = lobe(arc + .74, .11) * smoothstep(-.72,.59,-r.x);
  return vec3(.79,.89,1.) * (ceiling + 1.8 * horizon)
       + vec3(.66,.8,1.) * (bar * 1.8 + smoothstep(.47, .94, -r.z) * .49)
       + vec3(.26,.41,.76) * sill;
}
`;

export const glassFragment = projectionFilm + projectionStudio + `

void main() {
  float alpha = opacity();
  if (alpha < .001) discard;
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
  float white = smoothstep(.08, .73, bg.r);
  float sky = smoothstep(-.44, 1., n.y + p.y * .59);
  float depth = smoothstep(-.24, .26, p.z);
  float socket = smoothstep(-.06,.13,p.z) * (.22 + .78 * smoothstep(-.8, .45, n.y));
  vec3 body = mix(vec3(.002,.003,.006), vec3(.012,.019,.04), sky);
  body += bg * vec3(.21,.26,.33) * (.12 + sky);
  body += studio(inner) * vec3(.062,.107,.177) + environment(inner) * vec3(.04,.058,.081);
  float cut = inner.y + .28 * inner.x - .42;
  body += splitLight(cut, .067, .027) * vec3(.11,.18,.26) * smoothstep(-.18,.85,inner.z);
  vec3 city = environment(r);
  vec3 key = studio(r) * (.32 + .75 * fresnel) + (.16 + .28 * fresnel) * city * city;
  float sweep = r.x + .24 * r.y - .84 * uAim.x;
  key += vec3(.64,.8,1.) * lobe(sweep, .096) * lobe(r.y, .39) * (.096 + .36 * abs(uAim.x));
  vec3 glass = (body + key) * mix(.024,.88,depth * socket) + fresnel * vec3(.11,.18,.27);
  glass += vec3(.046,.063,.11) * pow(max(0., dot(n, normalize(vec3(-.72,.59,.22)))), 1.8) * depth;
  float slant = r.x - r.y * .36 - .74;
  glass += splitLight(slant, .046, .025) * vec3(.38,.57,.79) * smoothstep(.12,.57,r.z) * (.12 + socket);
  glass = mix(glass, bg * vec3(.85,.91,.98), white * (.055 + .23 * facing * socket));
  glass *= 1. - .68 * white * fresnel;
#ifdef PRISMATIC_EMISSION
  float bevel = smoothstep(.34, 1., 1. - facing);
  vec3 smoke = mix(vec3(.1,.19,.3), vec3(.36,.6,.87), sky);
  float shade = .39 + .27 * socket + .2 * sky;
  vec3 sleeve = bg * mix(.74, .96, depth) * mix(1., shade, white) + .014 * smoke;
  vec3 trim = key * (.022 + .66 * fresnel) + fresnel * smoke * .25;
  trim += splitLight(slant, .024, .023) * vec3(.024,.135,.29) * smoothstep(.21,.89,r.z);
  trim += splitLight(cut, .038, .017) * vec3(.2,.14,.08) * smoothstep(.19,.82,inner.z) * (.13 + .22 * bevel);
  vec3 clearGlass = mix(sleeve, glass, .136 + .25 * bevel) + trim * (.31 + .59 * socket);
  clearGlass *= 1. - .67 * white * fresnel;
  glass = mix(clearGlass, glass, white * .29);
#endif

  vec2 q = filmPoint();
  float radius = length(q / span);
  float edge = smoothstep(.32, .62, radius);
  float boundary = pane(q);
  float lens = (1. - facing) * mix(.38, .67, uBehind);
  float pressure = smoothstep(-.216, .092, boundary);
  vec2 warp = ray.xy * mix(.007, .235, pressure) * (.21 + 1.18 * lens) + .061 * edge * q;
  warp += n.xy * (.016 * uBehind * (1. - facing));
  warp.y += (q.x * q.x * .157 - .029 + q.x * .056) * pressure * (1. - uBehind * .66);
  vec2 st = q + warp;
  float d = pane(st);
  float spread = .002 + pressure * (.011 + .032 * lens);
  vec2 dispersion = (n.xy - ray.xy + q * .39) * spread;
  float falloff = .014 + .056 * smoothstep(.19, .51, -st.y) * (1. - .76 * uBehind);
  float opening = 1. - smoothstep(-falloff, .008, d);
  float echo = .51 * lobe(d, .28) + .21 * lobe(d, .58);
  vec2 refracted = vec2(inner.x * .87, -.33 * inner.y) + q * .69;
  vec3 reflection = bounce(refracted);
  vec3 innerFilm = reflection * (.032 + .16 * smoothstep(-.56,.74,inner.z));
  vec3 light = mix(vec3(.24,.62,1.), vec3(1.,.51,.22), smoothstep(-.58,.41,st.x - st.y * .44));
  float roll = sin(1.1 * uTime) * .22 - uAim.x * .56;
  float keyLight = lobe(st.x - .62 * st.y + roll - .61, .198) + lobe(st.y - st.x * .53 - .68 + .4 * roll, .157);
  float crystal = smoothstep(-.2,.65,inner.z - .48 * r.x);
#ifdef PRISMATIC_EMISSION
  float side = smoothstep(.34, .82, abs(st.x));
  float temple = lobe(inner.y - inner.x * .39 - .18, .29);
  float arch = smoothstep(-.46, .71, r.y + r.x * .29 + st.y * .54);
  float wall = .072 + .956 * side * (1. - smoothstep(.24, .60, abs(st.y + .091 * r.y)));
  wall *= .29 + .48 * arch + .51 * temple;
  float center = smoothstep(-.45, .62, st.x - st.y * .24);
  float caustic = d - .026 + (.128 * inner.x - .069 * n.y) * cos(4.3 * p.y) + .036 * inner.y;
  float split = (2. * center - 1.) * (.017 + .043 * side + .023 * lens);
  vec3 lines = splitLight(caustic, .04 + .041 * lens, split);
  vec3 rim = splitLight(d - .009, .009, split * .41);
  float ghost = lobe(pane(st + inner.xy * .30), .088);
  vec2 clampUv = clamp(st / span + .5, .012, .988);
  vec3 source = texture2D(uFrom, clampUv).rgb;
  if (uChange > 0.) source = mix(source, texture2D(uTo, clampUv).rgb, smoothstep(.08,.92,uChange));
  vec3 spill = mix(vec3(.29), bounce(st) * 2.8, smoothstep(.04, .51, abs(uChange * 2. - 1.)));
  vec3 lamp = mix(spill, source, .54 * (1. - smoothstep(-.115,-.009,d)));
  vec3 flare = mix(vec3(.021,.53,1.), vec3(1.,.165,.04), center);
  vec3 ink = mix(flare, reflection, .19);
  vec3 hot = mix(ink, lamp, .33);
  float surface = (.71 + .42 * crystal + .71 * keyLight + .16 * smoothstep(-.31,.73,n.y)) * wall;
  float bounceLight = (.74 + .51 * dot(lamp, vec3(.21,.715,.075))) * surface;
  vec3 radiance = (.78 * lines + .28 * rim) * bounceLight * (.39 + 1.54 * hot);
  vec3 haze = splitLight(caustic, .118 + .085 * lens, split * 2.4);
  radiance += (.36 * haze + .066 * lobe(d, .28)) * wall * hot;
  radiance += splitLight(cut + .09 * inner.y, .11, -.061) * hot * (.096 + .36 * side) * (1. - opening) * crystal;
  radiance += (.13 * ghost + .083 * echo) * hot;
  float leak = pane(st + inner.xy * vec2(.37, .81));
  radiance += splitLight(leak, .091, .065) * (.13 + .074 * keyLight) * ink * crystal * (1. - opening) * depth;
  radiance += splitLight(inner.x + .26 * inner.y + .87, .094, .061) * (.015 + .21 * bevel) * hot * (.26 + .74 * socket);
#else
  float filament = (.016 + (1.21 - crystal * .72) * keyLight + .056 * fresnel) * mix(1.,.57,uBehind);
  float caustic = d - .026 + .086 * inner.x * cos(4.3 * p.y);
  vec3 focus = splitLight(caustic, .033 + .023 * lens, .024 + .033 * lens);
  vec3 rim = splitLight(d - .012, .006, .012);
  float ghost = lobe(pane(st + inner.xy * .27), .085);
  vec3 radiance = (.69 * focus + .19 * rim) * filament;
  radiance += (.21 * lobe(d, .136) + .122 * ghost) * light * filament;
  radiance += (light * .041 + .19 * reflection) * echo;
  float leak = pane(st + inner.xy * vec2(.37, .81));
  radiance += splitLight(leak, .11, .073) * (.13 + .048 * keyLight) * light * crystal * (1. - opening) * depth;
#endif
  vec3 color = glass + uOpen * innerFilm * (.26 + .74 * socket) * (echo + .31);
  if (d < .014) {
#ifdef PRISMATIC_EMISSION
    vec2 printPoint = st * vec2(1.094, 1.081) - vec2(.018, -.003);
    float border = pane(printPoint);
    float guard = 1. - smoothstep(-.048, .023, border);
    float fringe = 1. - smoothstep(-.07, .006, border);
    vec3 screen = picture(clamp(printPoint, -.498 * span, .498 * span), dispersion * (.51 - .39 * fringe));
    opening *= 1. - smoothstep(-.017, .061, border);
    radiance *= 1. - guard * .9;
#else
    vec3 screen = picture(st, dispersion);
#endif
    float shield = (1. - smoothstep(-.19, -.04, d)) * (1. - .56 * fresnel);
    float clarity = mix(.76, .985, shield);
    float transmission = mix(clarity, .35 + .62 * facing, uBehind);
    float incidence = mix(.014, .24, uBehind) + pressure * .22;
    float bright = smoothstep(.46, .94, dot(screen, vec3(.213,.715,.072)));
    float thickness = (1. - facing * facing) * .68 + (1. - socket) * .32;
    float density = uBehind * bright * thickness;
    screen *= vec3(1.) - density * vec3(.55,.426,.25);
    screen *= 1. - bright * pressure * .21;
    incidence *= 1. - .56 * bright;
    color = mix(color, screen * transmission + glass * incidence, opening * uOpen);
  }
  color += uOpen * radiance * (1. - .19 * white);
  gl_FragColor = vec4(mix(bg, color, alpha), 1.);
  #include <colorspace_fragment>
}
`;
