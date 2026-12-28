import { LIGHT_FIELD as F } from "@/config/studyLightField";
import { SWEEP_GLSL } from "@/lib/themeSweep";

export const fieldVertex = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2., .99999, 1.);
}
`;

const shared = SWEEP_GLSL + `
varying vec2 vUv;
uniform vec3 uLens;
uniform vec2 uSize;
uniform vec2 uLean;
uniform float uTime;
uniform float uOpenness;

float lobe(float d, float w) {
  float r = d / max(.0001,w);
  return exp2(-r * r);
}

float dust(vec2 xy) {
  return fract(52.982 * fract(dot(xy, vec2(.06711056,.00583715)))) - .5;
}

vec3 split(float d, float w, float spread) {
  vec3 r = (vec3(d) + vec3(-spread, 0., spread)) / w;
  return exp2(-r * r);
}

vec3 halo(vec2 fromLens, vec3 stock, float paper) {
  vec2 q = fromLens / uLens.z;
  float lean = uLean.x + .26 * sin(uTime * .58);
  vec2 r = q + vec2(-.21, .53) - uLean * vec2(.102, .093);
  float caustic = r.y - r.x * (.48 - lean * .22) + .43 * r.x * r.x;
  float arc = caustic - .41 * sin(r.x * 2.32 - .087);
  float focus = lobe(r.x + .014, .31);
  float band = lobe(r.x - .024, .67);
  float feather = .093 + .49 * abs(r.x - lean * .28);
  vec3 wash = mix(vec3(.23,.36,.78), vec3(.56,.74,1.), lobe(q.x, .38));
  vec3 sun = mix(vec3(.59,.82,1.), vec3(1.,.691,.36), smoothstep(-.04,.34,r.x));
  vec3 g = split(arc, feather, .047 + .026 * lean);
  vec3 aura = lobe(length(q * vec2(.91,1.)), .79) * wash;
  vec3 beam = sun * band * lobe(arc, .27 + feather);
  vec3 fire = split(caustic - .021, .049 + feather * .5, .038) * lobe(r.x - .11, .33);
  float eclipse = lobe(q.y + .31, .87) * lobe(q.x, .6);
  vec3 dark = .028 * aura + .013 * beam + .086 * focus * g + .025 * fire;
  vec3 light = -.19 * eclipse * (vec3(1.02,.96,.78) - wash * .12)
             + .085 * beam + .267 * focus * g + .19 * fire;
  return stock + mix(dark,light,paper);
}

vec3 paperFinish(vec3 color, float a, float paper) {
  float grain = dust(gl_FragCoord.xy);
  return color + a * grain * mix(vec3(.0026), vec3(.018), paper);
}
`;

export const causticFragment = shared + `
void main() {
  vec3 bg = themeSweptColor(vUv);
  float paper = smoothstep(.08,.72,bg.r);
  vec2 q = (vUv - uLens.xy) * uSize / uSize.y;
  vec3 light = halo(q, bg, paper);
  vec3 color = paperFinish(light, lobe(length(q), uLens.z * .92), paper);
  gl_FragColor = vec4(mix(bg, color, uOpenness), 1.);
  #include <colorspace_fragment>
}
`;

const trail = `
uniform vec4 uTrace[${F.nodes}];
uniform vec4 uReach;
uniform float uEnergy;

vec4 trail(vec2 brush) {
  vec4 quiet = vec4(3.,0.,0.,0.);
  if (uEnergy == 0. || any(lessThan(vUv, uReach.xy)) || any(greaterThan(vUv, uReach.zw))) return quiet;
  vec2 sx = vec2(uSize.x/uSize.y,1.);
  vec3 bend = vec3(0.);
  float weight = 0.;
  float peak = 0.;
  for (int i = 0; i < ${F.nodes - 1}; i++) {
    vec4 a = uTrace[i], b = uTrace[i+1];
    vec2 delta = (b.xy - a.xy) * sx;
    vec2 origin = (vUv - a.xy) * sx;
    float t = clamp(dot(origin, delta) / max(dot(delta,delta), .0000002), 0., 1.);
    float age = (float(i) + t) / ${(F.nodes - 1).toFixed(1)};
    vec2 rel = origin - t * delta;
    float energy = mix(a.z, b.z, t);
    float amount = energy * brush.x / (1. + energy * (brush.x - 1.)) * (1. - age * age);
    float radius = (.013 + .081 * sqrt(amount)) * brush.y;
    vec2 n = rel / radius;
    float d2 = dot(n,n);
    float factor = exp2(-2.2 * d2) * amount;
    vec2 drift = delta / max(.051, length(delta));
    bend += vec3(n + drift * .31, d2) * factor;
    weight += factor;
    peak = max(peak, exp2(-1.35 * d2) * amount);
  }
  vec3 hit = bend / max(.0001, weight);
  return vec4(sqrt(hit.z), hit.xy, peak);
}
`;

export const rasterFragment = shared + trail + `
float raster(vec2 uv, float f) {
  vec2 p = uv * uSize / ${F.cells};
  p.x += .5 * mod(floor(p.y), 2.);
  vec2 cell = fract(p) - .5;
  float r = length(cell * vec2(1., 1.16));
  return 1. - smoothstep(.061, .31 + f * .15, r);
}

void main() {
  vec3 bg = themeSweptColor(vUv);
  float paper = smoothstep(.08,.72,bg.r);
  vec2 q = (vUv - uLens.xy) * uSize / uSize.y;
  vec4 touch = trail(vec2(${F.raster.gain}, ${F.raster.radius}));
  float grain = dust(gl_FragCoord.xy);
  float strength = smoothstep(.008,.81,touch.w);
  vec2 offset = touch.yz * (.031 + .004 * sin(6. * touch.x - uTime * 2.5)) * strength * uSize.y / uSize;
  float influence = lobe(length(q), uLens.z * .937);
  float shade = lobe(q.y + q.x * .21, .243) * .32 + .63 * influence;
  float screen = raster(vUv, 0.);
  vec3 stock = bg + mix(vec3(.008),vec3(-.106),paper) * (screen - .113) * (.28 + shade);
  vec3 light = halo(q, bg, paper);
  stock = mix(stock, light + stock - bg, .57);
  if (strength > .0) {
    vec3 plate = vec3(raster(vUv + offset * .82, strength), raster(vUv + offset, strength), raster(vUv + offset * 1.19, strength));
    float echo = lobe(touch.x - .71, .31);
    vec3 ink = mix(vec3(.149,.227,.33),vec3(.37,.52,.65),paper);
    vec3 tone = (plate + .017 + echo * .12) * ink;
    vec3 trailColor = mix(tone, -tone.zyx, paper);
    stock += strength * trailColor * (.7 + grain * .45);
  }
  gl_FragColor = vec4(mix(bg, paperFinish(stock, .94, paper), uOpenness), 1.);
  #include <colorspace_fragment>
}
`;

export const transmission = shared + trail;
