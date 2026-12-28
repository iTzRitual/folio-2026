import { projectionFilm, projectionStudio } from "../Projection/light";
import { spillOnGlass, spillOnPaper } from "./prism";

const negative = projectionFilm + `
uniform vec3 uShell;
#ifdef FOREGROUND
uniform vec2 uLens;
uniform vec2 uFinish;
#endif

vec2 alignFilm(vec2 p) {
  vec2 q = (p - uFilm.xy) * aspect / uFilm.z;
#ifdef VISOR
  q.y += .103 * q.x * q.x - .031 + q.x * (.045 - .086 * uAim.x);
  q.y *= 1.091 + .129 * q.x * q.x;
  q.x *= .966 + .078 * q.x * q.x;
#elif defined(FOREGROUND)
  q.y += q.x * (.005 - uAim.y * .024 + .047 * uFinish.x);
  q *= 1. + (.006 + .052 * uFinish.x) * q.x;
  q.x += (.093 - .036 * uFinish.x) * smoothstep(-.79, .64, q.x);
#elif defined(PROFILE)
  q.y += q.x * (.047 - uAim.y * .064);
  q *= 1. + (.113 - .061 * uBehind) * q.x;
  q.x += .048;
#endif
  return q;
}

float outline(vec2 q) {
#ifdef VISOR
  float a = smoothstep(.04, .94, uOpen);
  vec2 halfSpan = vec2(.13 + .67 * a, .015 + .458 * uOpen);
  float lower = lobe(q.x + .046 - uAim.x * .12, .128);
  q.y -= .066 * lower * (1. - smoothstep(-.49, -.17, q.y));
  float radius = .152 * uOpen + .014;
  vec2 v = abs(q) - halfSpan + radius;
  return min(max(v.x, v.y), 0.) + length(max(v, 0.)) - radius;
#elif defined(FOREGROUND)
  float radius = (.057 + .048 * uFinish.x + .139 * uFinish.y) * uOpen;
  vec2 bounds = .5 * span * vec2(.37 + .63 * uOpen, .091 + .909 * uOpen);
  bounds.x += (.134 + .036 * uFinish.x) * smoothstep(.034, .368, q.x) * uOpen;
  vec2 v = abs(q) - bounds + radius;
  return min(max(v.x, v.y), 0.) + length(max(v, 0.)) - radius;
#elif defined(PROFILE)
  return pane(q);
#else
  vec2 v = abs(q / span) * 2.;
  return pow(pow(v.x, 6.) + pow(v.y, 6.), 1. / 6.) * .5 - .5 + .31 * (1. - uOpen);
#endif
}

vec3 pigment(vec2 st) {
  vec2 p = clamp(st + .5, .012, .988);
  vec3 c = texture2D(uFrom, p).rgb;
  if (uChange > 0.) c = mix(c, texture2D(uTo, p).rgb, smoothstep(.09,.94,uChange));
  float value = max(c.r, max(c.b, c.g));
  return mix(vec3(.184,.349,.57), c / (.18 + value), smoothstep(.045,.31,value));
}

vec3 glint(vec2 q, float boundary) {
  float stripe = q.x - q.y * .31 + .12 * sin(uTime * .95) - .59 * uAim.x;
  float roll = lobe(stripe + .46, .22) + lobe(stripe - .75, .21);
  float flash = .27 + roll * .76 + .42 * smoothstep(.19, .45, abs(q.y));
  vec3 stain = mix(vec3(.092, .44, 1.), vec3(1.,.51,.22), smoothstep(-.47,.67,q.x-.35*q.y));
  vec3 caustic = splitLight(boundary - .012, .0165, .015);
  vec3 hair = splitLight(boundary, .0041, .0031);
  return (.313 * hair + .094 * caustic * stain + .038 * lobe(boundary, .06) * stain) * flash;
}

vec3 develop(vec2 q, float d, vec2 distortion) {
  float outer = smoothstep(-.114, .008, d);
  vec2 uv = q + distortion;
  vec2 split = outer * (.009 * q + distortion * .21);
  return picture(clamp(uv, -.498 * span, .498 * span), split);
}
`;

export const openFilm = negative + `
void main() {
  float alpha = opacity();
  if (alpha < .001) discard;
  vec2 p = vPoint.xy;
  vec2 q = alignFilm(p);
  vec3 bg = themeSweptColor(vScreen);
  float paper = smoothstep(.08, .73, bg.r);
  float d = outline(q);
  vec2 skull = (p - uShell.xy) / uShell.z;
  float floorLight = lobe(length((skull - vec2(.0,-.483)) * vec2(.31,1.)),.069);
  float shadow = lobe(length(skull * vec2(.94,.77)),.36);
  float ball = (1. - smoothstep(.39, .59, length(skull))) * shadow;
  float aura = max(ball, floorLight * .48);
  vec3 color = mix(bg + vec3(.008,.015,.025), bg * .88, paper);
  float support = 1. - smoothstep(.53, .655, abs(p.y));
#ifdef FOREGROUND
  ${spillOnPaper}
#elif defined(PRINT)
  float paperEdge = .008 * sin(q.x * 7. + q.y * 6. - uAim.y * 3.);
  float edge = 1. - smoothstep(-.043, .028, d + paperEdge);
  vec3 haze = textureLod(uBounce, .5 + .27 * sin(q * 1.33), 8.).rgb;
  float plume = max(lobe(d, .098) * .52, .33 * lobe(length(q * vec2(.74, 1.)), .69));
  color = mix(bg, haze, mix(.36, .222, paper));
  if (edge > 0.) {
    vec3 art = develop(q, d, .019 * q * lobe(d, .058));
    color = mix(color, art, edge);
    color *= 1. - .32 * ball;
  }
  support *= (1. - smoothstep(.51, .93, abs(p.x))) * clamp(max(plume, edge), 0., 1.);
  gl_FragColor = vec4(color, alpha * support * uOpen);
#else
  float air = 1. - smoothstep(.004, .31, d);
  float edge = 1. - smoothstep(-.0016, .004, d);
  float veil = lobe(d, .084);
  vec3 tint = mix(bounce(q), pigment(q / span) * .43, .47);
  vec3 flare = tint * (.047 * lobe(d,.157) + .075 * veil) * (1. - paper);
  color = mix(color, bg, air);
#ifdef PROFILE
  float bulb = lobe(q.x - .79, .165) * lobe(q.y - .062, .258);
  float spill = lobe(q.y + (q.x - .85) * .31 - .053, .035) * lobe(q.x - .93, .26);
  flare += (bulb * .45 + spill * .38) * tint;
#endif
  if (edge > 0.) {
    vec2 shift = q * lobe(d, .025) * .014;
    color = mix(color, develop(q, d, -shift), edge * uOpen);
  }
  color += (flare + glint(q, d)) * uOpen;
  support *= (1. - smoothstep(.73, .9, abs(p.x)));
  gl_FragColor = vec4(color, alpha * max(aura, air) * support);
#endif
  #include <colorspace_fragment>
}
`;

export const lensFilm = negative + projectionStudio + `
void main() {
  float alpha = opacity();
  if (alpha < .001) discard;
  vec3 p = vPoint;
  vec3 n = normalize(vNormal);
#ifdef FOREGROUND
  vec3 view = normalize(vec3(-p.xy * uLens.y, 1. - uLens.x - p.z * uLens.y));
#else
  vec3 view = normalize(vec3(-.25 * p.xy, 1.));
#endif
  float facing = clamp(dot(n, view), 0., 1.);
  float fresnel = pow(1. - facing, 2.65);
  vec3 r = reflect(-view, n);
  vec3 t = refract(-view, n, .66);
  vec3 opposite = normalize(p + t * (.51 + .19 * facing));
  vec3 inside = reflect(t, opposite);
  vec3 bg = themeSweptColor(vScreen);
  float paper = smoothstep(.08, .73, bg.r);
  float crown = smoothstep(-.52, .87, n.y + p.y * .69);
  float volume = smoothstep(-.36, .34, p.z);
  float jaw = .45 + .55 * smoothstep(-.88, .22, n.y);
  vec3 sky = environment(r);
  vec3 bounceRay = environment(inside);
  vec3 torch = studio(r) * (.44 + .55 * fresnel) + (.16 + .26 * fresnel) * sky * sky;
  float window = r.x + .245 * r.y - .68 * uAim.x;
  torch += vec3(.67,.8,1.) * lobe(window,.09) * lobe(r.y, .42) * (.09 + .24 * abs(uAim.x));
  vec3 glintColor = vec3(.43,.64,1.);
  float contour = inside.y + .26 * inside.x - .344;
  vec3 reflection = splitLight(contour, .053, .02) * glintColor * smoothstep(-.12,.88,inside.z);
  float thickness = (.28 + .72 * jaw) * (.4 + .6 * volume);
  vec3 surface = bg * mix(.62,.27, paper) * (.57 + .39 * crown);
  surface += (vec3(.012,.029,.059) * crown + .051 * bounceRay + .058 * studio(inside)) * thickness;
  surface += torch * (.15 + .72 * thickness) + .38 * reflection;
  surface += glintColor * (fresnel * .26 + .046 * crown * volume);
  surface *= 1. - .61 * paper * fresnel;
  vec2 plane = uShell.xy + p.xy * uShell.z;
#ifdef FOREGROUND
  plane = uShell.xy + p.xy * uShell.z / (1. - uLens.x - p.z * uLens.y);
#endif
  vec2 q = alignFilm(plane);
  float d = outline(q);
  vec3 color = surface;
#ifdef FOREGROUND
  ${spillOnGlass}
#elif defined(PRINT)
  vec2 hinge = alignFilm(uShell.xy);
  vec2 offset = (q - hinge) * (.664 - .10 * uBehind);
  float radial = dot(p.xy, p.xy);
  vec2 enlarged = hinge + offset * (1. + radial * .29);
  vec2 warp = t.xy * (.007 + .064 * fresnel + .25 * radial * radial);
  float interior = 1. - smoothstep(-.116, .065, outline(enlarged));
  float edge = 1. - smoothstep(-.19, .039, d);
  vec3 sharp = picture(clamp(enlarged + warp, -.499 * span, .499 * span), n.xy * (.002 + fresnel * .025));
  vec3 under = mix(bg, sharp, interior);
  float density = .81 - .59 * fresnel + .16 * smoothstep(-.28,.092,p.y);
  vec3 highlight = .89 * torch + .34 * reflection + fresnel * vec3(.044,.144,.295);
  color = mix(surface, under * (.67 + .32 * facing) + highlight * (.14 + fresnel), clamp(density * uOpen, 0., 1.));
  color += splitLight(window + .126, .023, .017) * .21 * edge * smoothstep(.5,.8,r.z);
#else
  float pressure = smoothstep(-.135, .068, d);
  vec2 bend = (.036 + .041 * fresnel) * t.xy * pressure;
  vec2 insideFilm = vec2(.65 * inside.x, -.34 * inside.y) + q * .61;
  vec3 ink = mix(pigment(insideFilm * .41), pigment(q / span), .55);
  vec3 rim = mix(vec3(.09,.29,1.),vec3(1.,.33,.102),smoothstep(-.67,.67,q.x - .118 * q.y));
  float slope = dot(inside, vec3(.43,.78,.26)) + q.y * .45;
  float ray = lobe(slope, .145) * (.42 + .58 * jaw);
  float side = smoothstep(.27, .73, abs(q.x));
  float zone = lobe(d, .261) + .29 * lobe(d, .51);
  float trace = d - .033 + .143 * inside.x + .041 * n.y;
  vec3 edgeGlow = splitLight(trace, .074 + .042 * fresnel, .035 + .068 * side);
  vec3 shine = mix(ink, rim, .28) * (.09 * ray * zone + edgeGlow * (.12 + .426 * side));
  shine += ink * (.082 * zone + .014 * thickness) * (.5 + .5 * crown);
  vec3 under = surface + shine * uOpen * (.95 - .37 * paper);
#ifdef VISOR
  float seal = 1. - smoothstep(-.002, .003, d);
  float shade = lobe(d - .037, .017);
  vec3 band = mix(under, under * .25 + ink * .031, shade);
  color = band;
  if (seal > 0.) {
    vec3 screen = develop(q, d, bend * .55);
    float dark = smoothstep(-.17, .01, d);
    float roll = lobe(q.x + .28 * q.y - .58 * uAim.x - .58, .092);
    vec3 highlight = (.03 * torch + .044 * roll * glintColor) * (.1 + .9 * pressure);
    color = mix(band, screen * (1. - .18 * dark) + highlight, seal * uOpen);
  }
  color += glint(q, d) * (.86 + .21 * fresnel) * uOpen;
#else
  float spill = lobe(q.x - .76, .46) * lobe(q.y,.43);
  vec2 edge = q + bend * .37;
  float merge = 1. - smoothstep(-.077,.018,outline(edge));
  color = under;
  vec3 source = develop(edge, d, bend * .29);
  color += (ink * .183 + rim * .044) * spill * uOpen * (.33 + .74 * thickness);
  color = mix(color, source * (.81 + .16 * facing) + under * (.081 + .23 * fresnel), merge * uOpen);
  color += glint(edge, outline(edge)) * uOpen;
#endif
#endif
  gl_FragColor = vec4(mix(bg, color, alpha), 1.);
  #include <colorspace_fragment>
}
`;
